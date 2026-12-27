import { drain, push } from "./uploadQueue.js";

const CHUNK_MS = 15000;
let session = null;
let auth = null;

const status = (text) => chrome.runtime.sendMessage({ target: "popup", type: "note", text }).catch(() => {});

async function flush() {
  await drain(() => auth, status);
  // A recording may have stopped while we were waiting; check the queue once more.
  await drain(() => auth, status);
  if (!session) chrome.runtime.sendMessage({ target: "background", type: "idle" });
}

function rotate() {
  const s = session;
  const previous = s.recorder;
  const recorder = new MediaRecorder(s.output.stream, { mimeType: "audio/webm;codecs=opus" });
  const seq = s.seq++;
  const startMs = Date.now() - s.startedAt;
  recorder.done = new Promise((resolve) => {
    let saved = Promise.resolve();
    recorder.ondataavailable = (e) => {
      if (e.data.size) saved = push({ kind: "chunk", recordingId: s.id, seq, startMs, blob: e.data });
    };
    recorder.onstop = () => saved.then(resolve);
  });
  recorder.start(); // each recorder produces a complete, playable file
  s.recorder = recorder;
  if (previous) {
    previous.stop();
    previous.done.then(() => drain(() => auth, status));
  }
}

async function start(msg) {
  if (session) throw new Error("A recording is already running");
  auth = msg.auth;
  const tab = await navigator.mediaDevices.getUserMedia({
    audio: { mandatory: { chromeMediaSource: "tab", chromeMediaSourceId: msg.streamId } },
  });
  const context = new AudioContext();
  const output = context.createMediaStreamDestination();
  const analyser = context.createAnalyser();
  analyser.fftSize = 256;
  const tabSource = context.createMediaStreamSource(tab);
  tabSource.connect(output);
  tabSource.connect(analyser);
  tabSource.connect(context.destination); // keep the tab audible

  let mic = null;
  if (msg.useMic) {
    try {
      mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const micSource = context.createMediaStreamSource(mic);
      micSource.connect(output);
      micSource.connect(analyser);
    } catch {
      status("Microphone not allowed. Recording tab audio only.");
    }
  }

  session = { id: msg.recordingId, tab, mic, context, output, seq: 0, startedAt: Date.now(), recorder: null };
  rotate();
  session.timer = setInterval(rotate, CHUNK_MS);
  const samples = new Uint8Array(analyser.fftSize);
  session.meter = setInterval(() => {
    analyser.getByteTimeDomainData(samples);
    chrome.runtime
      .sendMessage({ target: "popup", type: "wave", samples: Array.from(samples).filter((_, i) => i % 4 === 0) })
      .catch(() => {}); // popup closed
  }, 100);
  tab.getAudioTracks()[0].onended = stop; // tab closed
}

async function stop() {
  const s = session;
  if (!s) return;
  session = null;
  clearInterval(s.timer);
  clearInterval(s.meter);
  s.recorder.stop();
  await s.recorder.done;
  await push({ kind: "stop", recordingId: s.id });
  [s.tab, s.mic].forEach((stream) => stream?.getTracks().forEach((t) => t.stop()));
  await s.context.close();
  await chrome.runtime.sendMessage({ target: "background", type: "stopped" });
  flush();
}

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg.target !== "offscreen") return;
  (async () => {
    if (msg.type === "start") await start(msg);
    if (msg.type === "stop") await stop();
    if (msg.type === "drain") {
      auth = msg.auth;
      flush();
    }
    reply({ ok: true });
  })().catch((e) => reply({ ok: false, error: e.message }));
  return true;
});
