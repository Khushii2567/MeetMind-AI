import { useNavigate } from "react-router-dom";
import { Card, ErrorText, Title } from "../components/ui";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useFetch } from "../lib/useResults";

interface Status { llm_provider: string; llm_configured: boolean; whisper_model: string; diarization: boolean; retention_days: number }

export default function Settings() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data, error } = useFetch<Status>("/api/status");
  async function demo() {
    const { recording_id } = await api<{ recording_id: string }>("/api/demo", "POST");
    navigate(`/app/recordings/${recording_id}`);
  }
  return (
    <>
      <Title>Settings</Title>
      <div className="grid gap-4 md:grid-cols-2">
        <Card title="Account"><p>{user?.name}</p><p className="text-slate-400">{user?.email}</p></Card>
        <Card title="Server">
          <ErrorText>{error}</ErrorText>
          {data && (
            <ul className="text-sm">
              <li>AI provider: {data.llm_provider} ({data.llm_configured ? "key set" : "no key"})</li>
              <li>Whisper model: {data.whisper_model}</li>
              <li>Speaker labels: {data.diarization ? "on" : "off"}</li>
              <li>Audio retention: {data.retention_days ? `${data.retention_days} days` : "until you delete it"}</li>
            </ul>
          )}
          <p className="mt-2 text-xs text-slate-500">Change these in backend/.env and restart.</p>
        </Card>
        <Card title="Demo mode"><p className="mb-3 text-sm">Adds a clearly labelled sample meeting. No API calls.</p><button className="btn" onClick={demo}>Create demo recording</button></Card>
        <Card title="Browser extension"><p className="text-sm">Open chrome://extensions, turn on Developer mode, click Load unpacked and choose the extension folder.</p></Card>
      </div>
    </>
  );
}
