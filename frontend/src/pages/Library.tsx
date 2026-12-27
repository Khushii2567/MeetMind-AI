/* My Recordings, My Notes, Action Items and AI Chat. */
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import Chat from "../components/Chat";
import RecordingView from "../components/RecordingView";
import TaskList from "../components/TaskList";
import { Card, Empty, ErrorText, Spinner, Title } from "../components/ui";
import { api, fmt } from "../lib/api";
import { useFetch } from "../lib/useResults";
import type { Recording, Task } from "../types";

export function Recordings({ notes = false }: { notes?: boolean }) {
  const { data, error, reload } = useFetch<Recording[]>("/api/recordings");
  const [search, setSearch] = useState("");
  const [failure, setFailure] = useState("");

  async function remove(r: Recording) {
    if (!window.confirm(`Delete "${r.title}" with its audio, transcript and tasks?`)) return;
    try {
      await api(`/api/recordings/${r.recording_id}`, "DELETE");
      reload();
    } catch (e) {
      setFailure((e as Error).message);
    }
  }
  async function finish(r: Recording) {
    await api("/api/recordings/stop", "POST", { recording_id: r.recording_id }).catch((e) => setFailure(e.message));
    reload();
  }
  const list = data?.filter((r) => r.title.toLowerCase().includes(search.toLowerCase()) && (!notes || r.status === "ready"));
  return (
    <>
      <Title sub={notes ? "Open a recording for its summary and study notes." : undefined}>{notes ? "My Notes" : "My Recordings"}</Title>
      <input className="field mb-4" placeholder="Search by title" value={search} onChange={(e) => setSearch(e.target.value)} />
      <ErrorText>{error || failure}</ErrorText>
      {!list && !error && <Spinner />}
      {list?.length === 0 && <Empty>No recordings here yet.</Empty>}
      <div className="grid gap-3 md:grid-cols-2">
        {list?.map((r) => (
          <Card key={r.recording_id}>
            <div className="flex justify-between gap-2">
              <Link to={`/app/recordings/${r.recording_id}${notes ? "?tab=Summary" : ""}`} className="font-semibold hover:text-violet-300">{r.title}</Link>
              <button aria-label="Delete recording" className="cursor-pointer" onClick={() => remove(r)}><Trash2 className="size-4 text-red-300" /></button>
            </div>
            <p className="text-xs text-slate-400">{r.recording_type} · {fmt(r.duration)} · {r.status} · {new Date(r.created_at).toLocaleString()}</p>
            {r.status === "recording" && <button className="btn-ghost mt-2" onClick={() => finish(r)}>Finish interrupted recording</button>}
          </Card>
        ))}
      </div>
    </>
  );
}

export function Details() {
  const { id } = useParams();
  const tab = new URLSearchParams(window.location.search).get("tab");
  return <RecordingView key={id} id={id!} initial={tab === "Summary" ? "Summary" : "Overview"} />;
}

export function ActionItems() {
  const { data, error, reload } = useFetch<Task[]>("/api/tasks");
  const [filter, setFilter] = useState("All");
  return (
    <>
      <Title>Action Items</Title>
      <select className="field mb-4 max-w-48" aria-label="Filter" value={filter} onChange={(e) => setFilter(e.target.value)}>
        <option>All</option><option>Pending</option><option>Completed</option>
      </select>
      <ErrorText>{error}</ErrorText>
      {data ? <Card><TaskList tasks={data.filter((t) => filter === "All" || t.status === filter)} onChange={reload} /></Card> : !error && <Spinner />}
    </>
  );
}

export function AIChat() {
  const { data, error } = useFetch<Recording[]>("/api/recordings");
  const [id, setId] = useState("");
  return (
    <>
      <Title sub="Answers come only from the recording you select.">AI Chat</Title>
      <ErrorText>{error}</ErrorText>
      <select className="field mb-4" aria-label="Recording" value={id} onChange={(e) => setId(e.target.value)}>
        <option value="">Select a recording</option>
        {data?.filter((r) => r.status === "ready").map((r) => <option key={r.recording_id} value={r.recording_id}>{r.title}</option>)}
      </select>
      {id && <Card><Chat recordingId={id} /></Card>}
    </>
  );
}
