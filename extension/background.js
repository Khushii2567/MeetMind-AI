// Creates the offscreen recorder and keeps the toolbar badge in sync.
async function ensureOffscreen() {
  const found = await chrome.runtime.getContexts({ contextTypes: ["OFFSCREEN_DOCUMENT"] });
  if (!found.length) {
    await chrome.offscreen.createDocument({
      url: "offscreen.html",
      reasons: ["USER_MEDIA"],
      justification: "Record tab audio that the user asked to capture",
    });
  }
}

async function setRecording(state) {
  if (state) await chrome.storage.session.set({ recording: state });
  else await chrome.storage.session.remove("recording");
  await chrome.action.setBadgeText({ text: state ? "REC" : "" });
  await chrome.action.setBadgeBackgroundColor({ color: "#dc2626" });
}

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg.target !== "background") return;
  (async () => {
    if (msg.type === "start" || msg.type === "drain") {
      await ensureOffscreen();
      const result = await chrome.runtime.sendMessage({ ...msg, target: "offscreen" });
      if (result?.ok && msg.type === "start") {
        await setRecording({ recordingId: msg.recordingId, title: msg.title, startedAt: Date.now() });
      }
      reply(result);
    } else if (msg.type === "stopped") {
      await setRecording(null);
      reply({ ok: true });
    } else if (msg.type === "idle") {
      reply({ ok: true });
      await chrome.offscreen.closeDocument().catch(() => {});
    }
  })().catch((e) => reply({ ok: false, error: e.message }));
  return true;
});
