const $ = (id) => document.getElementById(id);
const note = (text) => ($("note").textContent = text || "");
const background = (msg) => chrome.runtime.sendMessage({ ...msg, target: "background" });
let timer;

async function api(path, body, auth) {
  const response = await fetch(auth.apiUrl + path, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(auth.token && { Authorization: `Bearer ${auth.token}` }) },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof data.detail === "string" ? data.detail : `Request failed (${response.status})`);
  return data;
}

async function render() {
  const { auth } = await chrome.storage.local.get("auth");
  const { recording } = await chrome.storage.session.get("recording");
  $("login").hidden = !!auth || !!recording;
  $("setup").hidden = !auth || !!recording;
  $("live").hidden = !recording;
  clearInterval(timer);
  if (recording) {
    const tick = () => {
      const s = Math.floor((Date.now() - recording.startedAt) / 1000);
      $("time").textContent = [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((n) => String(n).padStart(2, "0")).join(":");
    };
    tick();
    timer = setInterval(tick, 1000);
  }
}

$("login").onsubmit = async (e) => {
  e.preventDefault();
  try {
    const apiUrl = $("apiUrl").value.replace(/\/$/, "");
    const data = await api("/api/auth/login", { email: $("email").value, password: $("password").value }, { apiUrl });
    await chrome.storage.local.set({ auth: { apiUrl, token: data.token } });
    note("");
    render();
  } catch (err) {
    note(err.message);
  }
};

$("logout").onclick = async () => {
  await chrome.storage.local.remove("auth");
  render();
};

$("mic").onchange = async () => {
  if (!$("mic").checked) return;
  const permission = await navigator.permissions.query({ name: "microphone" });
  if (permission.state !== "granted") chrome.tabs.create({ url: "mic.html" });
};

function youtubeUrl(url) {
  const u = new URL(url);
  const id = u.searchParams.get("v");
  return u.hostname.endsWith("youtube.com") && id ? `https://www.youtube.com/watch?v=${id}` : "";
}

$("start").onclick = async () => {
  if (!$("consent").checked) return note("Please confirm you have permission to record.");
  $("start").disabled = true;
  try {
    const { auth } = await chrome.storage.local.get("auth");
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const url = tab.url || "";
    const video = url ? youtubeUrl(url) : "";
    const host = url ? new URL(url).hostname : "";
    const platform = video ? "youtube" : host.includes("meet.google") ? "google_meet" : host.includes("zoom") ? "zoom_web" : host.includes("teams") ? "teams_web" : "browser";
    const rec = await api("/api/recordings/start", {
      title: $("title").value || (tab.title || "").slice(0, 200),
      recording_type: video ? "video" : "meeting",
      source_platform: platform,
      source_url: video,
      language: $("language").value,
      consent: true,
    }, auth);
    const streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tab.id });
    const result = await background({ type: "start", auth, streamId, recordingId: rec.recording_id, title: rec.title, useMic: $("mic").checked });
    if (!result?.ok) {
      await api("/api/recordings/stop", { recording_id: rec.recording_id }, auth);
      throw new Error(result?.error || "Could not capture this tab");
    }
    note("");
    render();
  } catch (err) {
    note(err.message);
  } finally {
    $("start").disabled = false;
  }
};

$("stop").onclick = async () => {
  $("stop").disabled = true;
  await chrome.runtime.sendMessage({ target: "offscreen", type: "stop" });
  note("Stopped. Uploading the last part.");
  $("stop").disabled = false;
  render();
};

chrome.runtime.onMessage.addListener((msg) => {
  if (msg.target !== "popup") return;
  if (msg.type === "note") note(msg.text);
  if (msg.type === "wave") {
    const canvas = $("wave");
    const g = canvas.getContext("2d");
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.strokeStyle = "#60a5fa";
    g.beginPath();
    msg.samples.forEach((v, i) => g.lineTo((i / msg.samples.length) * canvas.width, (v / 255) * canvas.height));
    g.stroke();
  }
});

// Upload anything left over from an earlier network failure.
chrome.storage.local.get("auth").then(({ auth }) => auth && background({ type: "drain", auth }));
render();
