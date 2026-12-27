import { Check, Pencil, Trash2 } from "lucide-react";
import { FormEvent, useState } from "react";
import { Link } from "react-router-dom";
import { api, fmt } from "../lib/api";
import type { Task } from "../types";
import { Empty, ErrorText } from "./ui";

export default function TaskList({ tasks, onChange, recordingId }: { tasks: Task[]; onChange: () => void; recordingId?: string }) {
  const [editing, setEditing] = useState<Task | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState("");

  async function act(path: string, method: string, body?: object) {
    try {
      await api(path, method, body);
      setError("");
      onChange();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  function add(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    act("/api/tasks", "POST", { recording_id: recordingId, description: text.trim() });
    setText("");
  }
  function save(e: FormEvent) {
    e.preventDefault();
    const { task_id, description, assigned_to, deadline, priority } = editing!;
    act(`/api/tasks/${task_id}`, "PATCH", { description, assigned_to, deadline, priority });
    setEditing(null);
  }

  return (
    <div>
      <ErrorText>{error}</ErrorText>
      {!tasks.length && <Empty>No action items.</Empty>}
      <ul className="space-y-2">
        {tasks.map((t) =>
          editing?.task_id === t.task_id ? (
            <li key={t.task_id}>
              <form onSubmit={save} className="grid gap-2 sm:grid-cols-4">
                <input className="field sm:col-span-4" aria-label="Task" value={editing.description} onChange={(e) => setEditing({ ...editing, description: e.target.value })} />
                <input className="field" aria-label="Assigned to" value={editing.assigned_to} onChange={(e) => setEditing({ ...editing, assigned_to: e.target.value })} />
                <input className="field" aria-label="Deadline" value={editing.deadline} onChange={(e) => setEditing({ ...editing, deadline: e.target.value })} />
                <select className="field" aria-label="Priority" value={editing.priority} onChange={(e) => setEditing({ ...editing, priority: e.target.value as Task["priority"] })}>
                  <option>Low</option><option>Medium</option><option>High</option>
                </select>
                <button className="btn">Save</button>
              </form>
            </li>
          ) : (
            <li key={t.task_id} className="flex items-start gap-3 rounded-xl border border-white/10 p-3">
              <button aria-label="Toggle complete" onClick={() => act(`/api/tasks/${t.task_id}`, "PATCH", { status: t.status === "Completed" ? "Pending" : "Completed" })}
                className={`mt-0.5 grid size-5 shrink-0 cursor-pointer place-items-center rounded border ${t.status === "Completed" ? "border-emerald-400 bg-emerald-500" : "border-slate-500"}`}>
                {t.status === "Completed" && <Check className="size-3" />}
              </button>
              <div className="min-w-0 flex-1">
                <p className={t.status === "Completed" ? "text-slate-500 line-through" : ""}>{t.description}</p>
                <p className="text-xs text-slate-400">
                  Assigned: {t.assigned_to} · Due: {t.deadline} · {t.priority} priority · {t.status} ·{" "}
                  <Link className="text-blue-300" to={`/app/recordings/${t.recording_id}`}>at {fmt(t.timestamp)}</Link>
                </p>
                {t.related_discussion && <p className="text-xs text-slate-500">{t.related_discussion}</p>}
              </div>
              <button aria-label="Edit task" className="cursor-pointer" onClick={() => setEditing(t)}><Pencil className="size-4" /></button>
              <button aria-label="Delete task" className="cursor-pointer" onClick={() => act(`/api/tasks/${t.task_id}`, "DELETE")}><Trash2 className="size-4 text-red-300" /></button>
            </li>
          ),
        )}
      </ul>
      {recordingId && (
        <form onSubmit={add} className="mt-3 flex gap-2">
          <input className="field" placeholder="Add a task" value={text} onChange={(e) => setText(e.target.value)} />
          <button className="btn">Add</button>
        </form>
      )}
    </div>
  );
}
