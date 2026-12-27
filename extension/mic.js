navigator.mediaDevices
  .getUserMedia({ audio: true })
  .then((stream) => {
    stream.getTracks().forEach((t) => t.stop());
    document.getElementById("out").textContent = "Done. Close this tab and open MeetMind AI again.";
  })
  .catch((e) => (document.getElementById("out").textContent = "Permission not granted: " + e.message));
