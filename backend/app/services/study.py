"""Revision notes, concepts, Q&A, MCQs and flashcards."""
from app.services import llm
from app.services.summarization import SYSTEM, transcript_lines, windows

SHAPES = {
    "notes": '{"notes":[{"heading":str,"points":[str]}],"concepts":[{"term":str,"definition":str,"explanation":str}],'
    '"formulas":[str],"terminology":[str]}',
    "quiz": '{"questions":[{"question":str,"answer":str}],"mcqs":[{"question":str,"options":[str,str,str,str],'
    '"answer_index":int,"explanation":str}],"flashcards":[{"front":str,"back":str}]}',
}


def valid_mcq(item) -> bool:
    return (
        isinstance(item, dict)
        and isinstance(item.get("options"), list)
        and len(item["options"]) >= 2
        and isinstance(item.get("answer_index"), int)
        and 0 <= item["answer_index"] < len(item["options"])
    )


async def generate(kind: str, segments: list[dict], names: dict | None = None) -> dict:
    """kind is 'notes' or 'quiz'. Each window is processed and the lists are joined."""
    parts = windows(transcript_lines(segments, names))
    if not parts:
        raise llm.LLMError("The transcript is empty")
    keys = ["notes", "concepts", "formulas", "terminology"] if kind == "notes" else ["questions", "mcqs", "flashcards"]
    result: dict = {k: [] for k in keys}
    amount = "" if len(parts) == 1 else "Keep it brief: at most 4 items per list. "
    for part in parts:
        data = await llm.generate_json(SYSTEM, f"{amount}Return {SHAPES[kind]}\n\nTRANSCRIPT:\n{part}")
        for key in keys:
            if isinstance(data.get(key), list):
                result[key].extend(x for x in data[key] if x not in result[key])
    if "mcqs" in result:
        result["mcqs"] = [m for m in result["mcqs"] if valid_mcq(m)]
    return result
