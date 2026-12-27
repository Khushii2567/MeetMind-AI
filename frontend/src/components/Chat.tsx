import { Send } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import { api, fmt } from "../lib/api";
import type { Message } from "../types";
import { Empty, ErrorText, Spinner } from "./ui";

const SUGGESTIONS = ["What were the important decisions?", "What tasks were assigned to me?", "Explain this in simple language.", "Give me the five most important concepts."];

export default function Chat({ recordingId }: { recordingId: string }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setMessages([]);
    api<{ messages: Message[] }>(`/api/ai/chat/${recordingId}`).then((d) => setMessages(d.messages)).catch((e) => setError(e.message));
  }, [recordingId]);

  async function ask(question: string) {
    if (!question.trim() || busy) return;
    setBusy(true);
    setError("");
    setText("");
    setMessages((m) => [...m, { role: "user", content: question }]);
    try {
      const reply = await api<{ answer: string; references: Message["references"] }>(`/api/ai/chat/${recordingId}`, "POST", { question });
      setMessages((m) => [...m, { role: "assistant", content: reply.answer, references: reply.references }]);
    } catch (e) {
      setError((e as Error).message);
      setText(question);
      setMessages((m) => m.slice(0, -1));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="max-h-[28rem] space-y-3 overflow-y-auto">
        {!messages.length && <Empty>Ask anything about this recording.</Empty>}
        {messages.map((m, i) => (
          <div key={i} className={`max-w-[85%] rounded-2xl p-3 text-sm whitespace-pre-wrap ${m.role === "user" ? "ml-auto bg-violet-600/40" : "bg-white/5"}`}>
            {m.content}
            {!!m.references?.length && (
              <details className="mt-2 text-xs text-slate-400">
                <summary className="cursor-pointer">Sources: {m.references.map((r) => fmt(r.start)).join(", ")}</summary>
                {m.references.map((r, j) => <p key={j} className="mt-1">[{fmt(r.start)}] {r.text}</p>)}
              </details>
            )}
          </div>
        ))}
        {busy && <Spinner label="Searching the transcript" />}
      </div>
      <ErrorText>{error}</ErrorText>
      <div className="my-3 flex flex-wrap gap-2">{SUGGESTIONS.map((s) => <button key={s} className="btn-ghost" onClick={() => ask(s)}>{s}</button>)}</div>
      <form onSubmit={(e: FormEvent) => { e.preventDefault(); ask(text); }} className="flex gap-2">
        <input className="field" placeholder="Ask a question" value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn" disabled={busy} aria-label="Send"><Send className="size-4" /></button>
      </form>
    </div>
  );
}
