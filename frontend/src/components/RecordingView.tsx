import { motion } from "framer-motion";
import { useState } from "react";
import { api, fmt } from "../lib/api";
import { useResults } from "../lib/useResults";
import type { Results, Summary } from "../types";
import Chat from "./Chat";
import Study from "./Study";
import TaskList from "./TaskList";
import Transcript from "./Transcript";
import { Card, Empty, ErrorText, Spinner } from "./ui";

const SECTIONS: [keyof Summary, string][] = [
  ["key_points", "Main discussion points"], ["decisions", "Important decisions"], ["problems", "Problems discussed"],
  ["solutions", "Proposed solutions"], ["unresolved_questions", "Unresolved questions"], ["deadlines", "Deadlines"], ["takeaways", "Key takeaways"],
];
const TABS = ["Overview", "Transcript", "Summary", "Action Items", "Study", "AI Chat"] as const;

function SummaryView({ summary }: { summary: Summary | null }) {
  if (!summary) return <Empty>No summary yet.</Empty>;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card title="Executive summary" className="md:col-span-2"><p className="text-sm">{summary.executive_summary}</p></Card>
      <Card title="Detailed summary" className="md:col-span-2"><p className="text-sm whitespace-pre-wrap">{summary.detailed_summary}</p></Card>
      {SECTIONS.map(([key, label]) => {
        const items = (summary[key] ?? []) as string[];
        return <Card key={key} title={label}>{items.length ? <ul className="list-disc pl-5 text-sm">{items.map((x, i) => <li key={i}>{x}</li>)}</ul> : <Empty>Not discussed.</Empty>}</Card>;
      })}
      {!!summary.chapters?.length && (
        <Card title="Chapters" className="md:col-span-2">
          {summary.chapters.map((c, i) => <p key={i} className="mb-2 text-sm"><span className="font-mono text-blue-300">{c.start}</span> <strong>{c.title}</strong>: {c.summary}</p>)}
        </Card>
      )}
    </div>
  );
}

function Overview({ data }: { data: Results }) {
  return (
    <Card title="Overview">
      <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        {[["Status", data.recording.status], ["Duration", fmt(data.recording.duration)], ["Segments", data.segments.length], ["Action items", data.tasks.length]].map(([k, v]) => (
          <div key={k}><dt className="text-slate-400">{k}</dt><dd className="text-lg font-semibold">{v}</dd></div>
        ))}
      </dl>
      <p className="mt-4 text-sm">{data.summary?.executive_summary}</p>
    </Card>
  );
}

export default function RecordingView({ id, initial = "Overview" }: { id: string; initial?: (typeof TABS)[number] }) {
  const { data, error, reload } = useResults(id);
  const [tab, setTab] = useState<(typeof TABS)[number]>(initial);
  const [actionError, setActionError] = useState("");
  if (!data) return error ? <ErrorText>{error}</ErrorText> : <Spinner />;

  async function run(path: string) {
    try {
      await api(path, "POST");
      setActionError("");
      reload();
    } catch (e) {
      setActionError((e as Error).message);
    }
  }
  const jobs = Object.entries(data.jobs).filter(([, j]) => j.status !== "done");
  return (
    <div>
      <h2 className="text-xl font-semibold">{data.recording.title}</h2>
      {data.recording.source_platform === "demo" && <p className="text-sm text-amber-300">Demo data, written in advance. No AI was run.</p>}
      <p className="text-sm text-slate-400">
        {data.recording.status === "processing" || data.recording.status === "recording"
          ? `${data.recording.status === "recording" ? "Recording" : "Processing"}: ${data.chunks.done}/${data.chunks.total} audio parts transcribed`
          : `Status: ${data.recording.status}`}
      </p>
      {data.chunks.total > 0 && data.recording.status === "processing" && (
        <div className="my-2 h-1.5 rounded bg-white/10"><div className="h-full rounded bg-blue-400 transition-all" style={{ width: `${(data.chunks.done / data.chunks.total) * 100}%` }} /></div>
      )}
      <ErrorText>{data.recording.warning}</ErrorText>
      {data.recording.warning?.includes("Retry") && <button className="btn-ghost" onClick={() => run(`/api/recordings/${id}/retry`)}>Retry</button>}
      {jobs.map(([kind, j]) =>
        j.status === "failed" ? <ErrorText key={kind}>{`${kind} failed: ${j.error}`}</ErrorText> : <Spinner key={kind} label={`Generating ${kind} ${j.progress ? Math.round(j.progress * 100) + "%" : ""}`} />,
      )}
      <div className="my-3 flex flex-wrap gap-2">
        {[["Summarize", "summarize"], ["Extract tasks", "extract-tasks"], ["Make notes", "generate-notes"], ["Make quiz and flashcards", "generate-quiz"]].map(([label, path]) => (
          <button key={path} className="btn-ghost" disabled={!data.segments.length} onClick={() => run(`/api/ai/${path}/${id}`)}>{label}</button>
        ))}
      </div>
      <ErrorText>{actionError || error}</ErrorText>
      <div role="tablist" className="mb-4 flex gap-1 overflow-x-auto border-b border-white/10">
        {TABS.map((t) => (
          <button role="tab" aria-selected={tab === t} key={t} onClick={() => setTab(t)} className="relative cursor-pointer px-3 py-2 text-sm whitespace-nowrap">
            {t}
            {tab === t && <motion.span layoutId="tab" className="absolute inset-x-0 bottom-0 h-0.5 bg-violet-400" />}
          </button>
        ))}
      </div>
      {tab === "Overview" && <Overview data={data} />}
      {tab === "Transcript" && <Card><Transcript data={data} reload={reload} /></Card>}
      {tab === "Summary" && <SummaryView summary={data.summary} />}
      {tab === "Action Items" && <Card><TaskList tasks={data.tasks} onChange={reload} recordingId={id} /></Card>}
      {tab === "Study" && <Study study={data.study} />}
      {tab === "AI Chat" && <Card><Chat recordingId={id} /></Card>}
    </div>
  );
}
