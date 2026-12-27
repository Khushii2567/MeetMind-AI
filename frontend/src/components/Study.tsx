import { useState } from "react";
import type { Study as StudyData } from "../types";
import { Card, Empty } from "./ui";

function Flashcard({ front, back }: { front: string; back: string }) {
  const [flipped, setFlipped] = useState(false);
  return (
    <button onClick={() => setFlipped(!flipped)} className="glass min-h-28 cursor-pointer p-4 text-sm">
      {flipped ? back : <strong>{front}</strong>}
    </button>
  );
}

function Mcq({ item }: { item: NonNullable<StudyData["mcqs"]>[number] }) {
  const [picked, setPicked] = useState<number | null>(null);
  return (
    <div className="mb-4">
      <p className="font-medium">{item.question}</p>
      {item.options.map((o, i) => (
        <button key={i} onClick={() => setPicked(i)} className={`btn-ghost mt-1 mr-2 ${picked !== null && i === item.answer_index ? "bg-emerald-600/40" : picked === i ? "bg-red-600/40" : ""}`}>{o}</button>
      ))}
      {picked !== null && <p className="mt-1 text-xs text-slate-400">{item.explanation}</p>}
    </div>
  );
}

export default function Study({ study }: { study: StudyData | null }) {
  if (!study) return <Empty>Generate notes or a quiz to see them here.</Empty>;
  return (
    <div className="space-y-4">
      {!!study.notes?.length && (
        <Card title="Revision notes">
          {study.notes.map((n, i) => <div key={i} className="mb-3"><h4 className="font-semibold">{n.heading}</h4><ul className="list-disc pl-5 text-sm">{n.points?.map((p, j) => <li key={j}>{p}</li>)}</ul></div>)}
        </Card>
      )}
      {!!study.concepts?.length && (
        <Card title="Key concepts">
          {study.concepts.map((c, i) => <p key={i} className="mb-2 text-sm"><strong>{c.term}:</strong> {c.definition} <span className="text-slate-400">{c.explanation}</span></p>)}
        </Card>
      )}
      {!!(study.formulas?.length || study.terminology?.length) && (
        <Card title="Formulas and terms">
          {study.formulas?.map((f, i) => <code key={i} className="block text-sm">{f}</code>)}
          <p className="text-sm text-slate-300">{study.terminology?.join(", ")}</p>
        </Card>
      )}
      {!!study.questions?.length && (
        <Card title="Questions and answers">
          {study.questions.map((q, i) => <details key={i} className="mb-2 text-sm"><summary className="cursor-pointer">{q.question}</summary><p className="pl-4 text-slate-300">{q.answer}</p></details>)}
        </Card>
      )}
      {!!study.mcqs?.length && <Card title="MCQs">{study.mcqs.map((m, i) => <Mcq key={i} item={m} />)}</Card>}
      {!!study.flashcards?.length && (
        <Card title="Flashcards (click to flip)"><div className="grid gap-3 sm:grid-cols-3">{study.flashcards.map((f, i) => <Flashcard key={i} {...f} />)}</div></Card>
      )}
    </div>
  );
}
