import { useState } from "react";
import { api, fmt } from "../lib/api";
import type { Results, Segment } from "../types";
import { Empty, ErrorText } from "./ui";

export default function Transcript({ data, reload }: { data: Results; reload: () => void }) {
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const [error, setError] = useState("");
  const names = data.speaker_names;
  const speaker = (s: Segment) => (s.speaker_id ? names[s.speaker_id] : "");

  async function run(path: string, body: object) {
    try {
      await api(path, "PATCH", body);
      setEditing(null);
      setError("");
      reload();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  function rename(id: string) {
    const name = window.prompt("Rename speaker", names[id]);
    if (name?.trim()) run(`/api/recordings/${data.recording.recording_id}/speakers`, { names: { [id]: name } });
  }
  function download() {
    const text = data.segments.map((s) => `[${fmt(s.start)}] ${speaker(s) ? speaker(s) + ": " : ""}${s.text}`).join("\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    link.download = "transcript.txt";
    link.click();
  }

  if (!data.segments.length) return <Empty>No transcript yet.</Empty>;
  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-2">
        {Object.entries(names).map(([id, name]) => (
          <button key={id} className="btn-ghost" onClick={() => rename(id)}>{name} ✎</button>
        ))}
        <button className="btn-ghost ml-auto" onClick={download}>Download</button>
      </div>
      <ErrorText>{error}</ErrorText>
      <ol className="max-h-[32rem] space-y-2 overflow-y-auto">
        {data.segments.map((s) => (
          <li key={s.segment_id} className="flex gap-3 text-sm">
            <span className="w-14 shrink-0 font-mono text-blue-300">{fmt(s.start)}</span>
            <div className="flex-1">
              {speaker(s) && <span className="mr-2 font-semibold text-violet-300">{speaker(s)}</span>}
              {editing?.id === s.segment_id ? (
                <div className="flex gap-2">
                  <textarea className="field" value={editing.text} onChange={(e) => setEditing({ id: s.segment_id, text: e.target.value })} />
                  <button className="btn" onClick={() => run(`/api/transcripts/segments/${s.segment_id}`, { text: editing.text })}>Save</button>
                  <button className="btn-ghost" onClick={() => setEditing(null)}>Cancel</button>
                </div>
              ) : (
                <button className="cursor-text text-left" title="Click to correct" onClick={() => setEditing({ id: s.segment_id, text: s.text })}>{s.text}</button>
              )}
              {s.confidence != null && s.confidence < 0.5 && <span className="ml-2 text-xs text-amber-400">low confidence</span>}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
