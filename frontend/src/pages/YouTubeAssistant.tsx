import { ExternalLink, Play, Square } from "lucide-react";
import { useEffect, useState } from "react";
import RecordingView from "../components/RecordingView";
import Waveform from "../components/Waveform";
import { Card, ErrorText, Spinner, Title } from "../components/ui";
import { api, fmt } from "../lib/api";
import { useRecorder } from "../lib/recorder";

interface Video { recording_id: string; title: string; url: string; source: "captions" | "audio" }

export default function YouTubeAssistant() {
  const recorder = useRecorder();
  const [url, setUrl] = useState("");
  const [captions, setCaptions] = useState(true);
  const [consent, setConsent] = useState(false);
  const [video, setVideo] = useState<Video | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function analyze() {
    setBusy(true);
    setError("");
    try {
      setVideo(await api<Video>("/api/youtube/analyze", "POST", { url, use_captions: captions }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  // A repeat listen creates a new recording; follow it.
  useEffect(() => {
    const id = recorder.recordingId;
    if (id) setVideo((v) => (v && v.source === "audio" ? { ...v, recording_id: id } : v));
  }, [recorder.recordingId]);
  const shown = video?.recording_id;
  return (
    <>
      <Title sub="Use captions when they exist, or listen to the video's audio.">YouTube Assistant</Title>
      <Card className="mb-4">
        <div className="flex flex-wrap gap-2">
          <input className="field flex-1" placeholder="https://www.youtube.com/watch?v=..." value={url} onChange={(e) => setUrl(e.target.value)} />
          <button className="btn" disabled={!url || busy} onClick={analyze}>Analyze</button>
          <button className="btn-ghost" disabled={!url.startsWith("https://")} onClick={() => window.open(url, "_blank", "noopener")}><ExternalLink className="size-4" />Open Video</button>
        </div>
        <label className="mt-3 block text-sm"><input type="checkbox" checked={captions} onChange={(e) => setCaptions(e.target.checked)} /> Try captions first (faster)</label>
        {busy && <Spinner label="Checking the video" />}
        <ErrorText>{error}</ErrorText>
        {video && (
          <div className="mt-4">
            <p className="font-semibold">{video.title}</p>
            {video.source === "captions" ? (
              <p className="text-sm text-emerald-300">Transcript taken from captions.</p>
            ) : (
              <>
                <p className="text-sm text-slate-300">Open the video, press Start Listening, choose its tab with "Also share tab audio", then play it at normal speed.</p>
                <label className="block text-sm"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> I want to capture this tab's audio for my own study</label>
                <div className="my-2 flex items-center gap-3">
                  <button className="btn" disabled={!consent || !!recorder.recordingId || recorder.busy}
                    onClick={() => recorder.start({ title: video.title, recording_type: "video", source_platform: "youtube", source_url: video.url, language: "auto", useMic: false })}>
                    <Play className="size-4" />Start Listening
                  </button>
                  <button className="btn-ghost" disabled={!recorder.recordingId} onClick={recorder.stop}><Square className="size-4" />Stop Listening</button>
                  <span className="font-mono">{fmt(recorder.seconds)}</span>
                </div>
                <Waveform analyser={recorder.analyser} />
                <ErrorText>{recorder.note}</ErrorText>
              </>
            )}
          </div>
        )}
      </Card>
      {shown && <RecordingView key={shown} id={shown} initial="Transcript" />}
    </>
  );
}
