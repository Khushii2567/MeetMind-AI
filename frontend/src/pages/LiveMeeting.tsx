import { Mic, Square, Upload } from "lucide-react";
import { ChangeEvent, useState } from "react";
import { useNavigate } from "react-router-dom";
import RecordingView from "../components/RecordingView";
import Waveform from "../components/Waveform";
import { Card, ErrorText, Spinner, Title } from "../components/ui";
import { api, fmt } from "../lib/api";
import { useRecorder } from "../lib/recorder";

export default function LiveMeeting() {
  const recorder = useRecorder();
  const navigate = useNavigate();
  const [title, setTitle] = useState("");
  const [language, setLanguage] = useState("auto");
  const [useMic, setUseMic] = useState(true);
  const [consent, setConsent] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  async function upload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const form = new FormData();
    form.append("file", file);
    form.append("consent", "true");
    form.append("language", language);
    form.append("title", title);
    setUploading(true);
    try {
      const { recording_id } = await api<{ recording_id: string }>("/api/audio/upload", "POST", form);
      navigate(`/app/recordings/${recording_id}`);
    } catch (err) {
      setError((err as Error).message);
      setUploading(false);
    }
  }

  return (
    <>
      <Title sub='Click Start, pick the meeting tab and turn on "Also share tab audio". Or use the MeetMind extension.'>Live Meeting</Title>
      <Card className="mb-4">
        <div className="mb-3 grid gap-3 sm:grid-cols-2">
          <input className="field" placeholder="Meeting title" value={title} onChange={(e) => setTitle(e.target.value)} />
          <select className="field" aria-label="Language" value={language} onChange={(e) => setLanguage(e.target.value)}>
            <option value="auto">Detect language</option><option value="en">English</option><option value="hi">Hindi</option>
          </select>
        </div>
        <label className="mr-6 text-sm"><input type="checkbox" checked={useMic} onChange={(e) => setUseMic(e.target.checked)} /> Include my microphone</label>
        <label className="text-sm"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> I have permission to record, and participants know</label>
        <div className="my-3 flex flex-wrap items-center gap-3">
          <button className="btn" disabled={!consent || !!recorder.recordingId || recorder.busy}
            onClick={() => recorder.start({ title, language, useMic, recording_type: "meeting", source_platform: "browser" })}>
            <Mic className="size-4" />Start Recording
          </button>
          <button className="btn-ghost" disabled={!recorder.recordingId} onClick={recorder.stop}><Square className="size-4" />Stop Recording</button>
          <span className="font-mono text-2xl">{fmt(recorder.seconds)}</span>
          <span className={recorder.recordingId ? "text-red-400" : "text-slate-400"}>{recorder.recordingId ? "● Recording" : "Not recording"}</span>
          <label className={`btn-ghost ml-auto ${consent ? "" : "opacity-50"}`}>
            <Upload className="size-4" />Upload audio file
            <input type="file" hidden disabled={!consent || uploading} accept=".webm,.wav,.mp3,.m4a,.ogg,.mp4,.flac,.aac" onChange={upload} />
          </label>
        </div>
        <Waveform analyser={recorder.analyser} />
        {uploading && <Spinner label="Uploading" />}
        <ErrorText>{recorder.note || error}</ErrorText>
      </Card>
      {recorder.lastId && <RecordingView key={recorder.lastId} id={recorder.lastId} initial="Transcript" />}
    </>
  );
}
