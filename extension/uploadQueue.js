// Durable, ordered upload queue in IndexedDB. Chunks survive network failures.
const open = () =>
  new Promise((resolve, reject) => {
    const req = indexedDB.open("meetmind", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("queue", { autoIncrement: true });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

async function run(mode, action) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("queue", mode);
    const req = action(tx.objectStore("queue"));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = () => reject(tx.error);
  });
}

export const push = (item) => run("readwrite", (s) => s.add(item));
const firstKey = async () => (await run("readonly", (s) => s.getAllKeys()))[0];

let running = null;
// Every caller waits for the same run, so nobody thinks the queue is empty too early.
export function drain(auth, onStatus) {
  running ??= work(auth, onStatus).finally(() => (running = null));
  return running;
}

async function work(auth, onStatus) {
  let delay = 1000;
  let key;
  while ((key = await firstKey()) !== undefined) {
    const item = await run("readonly", (s) => s.get(key));
    let response;
    try {
      response = await send(auth(), item);
    } catch {
      response = null; // offline
    }
    if (response?.status === 401) return onStatus("Session expired. Log in again to upload saved audio.");
    if (!response || response.status >= 500 || response.status === 429) {
      onStatus("Server unreachable. Audio is saved and will be retried.");
      await new Promise((r) => setTimeout(r, delay));
      delay = Math.min(delay * 2, 30000);
      continue;
    }
    if (!response.ok) onStatus(`Upload rejected (${response.status})`);
    await run("readwrite", (s) => s.delete(key));
    delay = 1000;
  }
}

function send({ apiUrl, token }, item) {
  const headers = { Authorization: `Bearer ${token}` };
  if (item.kind === "stop") {
    headers["Content-Type"] = "application/json";
    return fetch(`${apiUrl}/api/recordings/stop`, {
      method: "POST",
      headers,
      body: JSON.stringify({ recording_id: item.recordingId }),
    });
  }
  const form = new FormData();
  form.append("recording_id", item.recordingId);
  form.append("seq", item.seq);
  form.append("start_ms", item.startMs);
  form.append("file", item.blob, `${item.seq}.webm`);
  return fetch(`${apiUrl}/api/audio/upload`, { method: "POST", headers, body: form });
}
