import { Link } from "react-router-dom";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import TaskList from "../components/TaskList";
import { Card, Empty, ErrorText, Spinner, Title } from "../components/ui";
import { useFetch } from "../lib/useResults";
import type { Recording, Task } from "../types";

interface Stats { meetings: number; videos: number; hours: number; tasks: number; recent: Recording[]; pending: Task[]; weekly: { day: string; recordings: number; minutes: number }[] }

export default function Overview() {
  const { data, error, reload } = useFetch<Stats>("/api/dashboard");
  if (!data) return error ? <ErrorText>{error}</ErrorText> : <Spinner />;
  return (
    <>
      <Title sub="Your activity at a glance">Overview</Title>
      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[["Meetings recorded", data.meetings], ["Videos analyzed", data.videos], ["Hours processed", data.hours], ["Tasks extracted", data.tasks]].map(([label, value]) => (
          <Card key={label}><p className="text-sm text-slate-400">{label}</p><p className="text-3xl font-bold">{value}</p></Card>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Minutes processed this week" className="lg:col-span-2">
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={data.weekly}><XAxis dataKey="day" stroke="#94a3b8" /><YAxis stroke="#94a3b8" /><Tooltip contentStyle={{ background: "#111735", border: "none" }} /><Bar dataKey="minutes" fill="#8b5cf6" radius={[6, 6, 0, 0]} /></BarChart>
          </ResponsiveContainer>
        </Card>
        <Card title="Recent recordings">
          {!data.recent.length && <Empty>Nothing yet. Try a live recording, or the demo in Settings.</Empty>}
          {data.recent.map((r) => <Link key={r.recording_id} to={`/app/recordings/${r.recording_id}`} className="block rounded-lg p-2 text-sm hover:bg-white/5">{r.title} <span className="text-slate-500">· {r.status}</span></Link>)}
        </Card>
        <Card title="Pending tasks"><TaskList tasks={data.pending} onChange={reload} /></Card>
      </div>
    </>
  );
}
