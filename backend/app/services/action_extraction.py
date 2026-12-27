"""Extract tasks, then verify assignee and deadline against the transcript."""
import re

from app.services import llm
from app.services.summarization import SYSTEM, transcript_lines, windows

NOT_SPECIFIED = "Not specified"
PRIORITIES = {"low": "Low", "medium": "Medium", "high": "High"}


def parse_time(value) -> float:
    try:
        seconds = 0.0
        for part in str(value).strip("[] ").split(":"):
            seconds = seconds * 60 + float(part)
        return seconds
    except ValueError:
        return 0.0


def _mentioned(value: str, haystack: str) -> bool:
    value = value.strip().lower()
    return bool(value) and re.search(rf"(?<!\w){re.escape(value)}(?!\w)", haystack) is not None


def verify(raw: dict, haystack: str) -> dict | None:
    """Blank out any assignee or deadline that does not appear in the source."""
    description = str(raw.get("description") or "").strip()
    if not description:
        return None

    def checked(key):
        value = str(raw.get(key) or "").strip()
        return value if _mentioned(value, haystack) else NOT_SPECIFIED

    return {
        "description": description,
        "assigned_to": checked("assigned_to"),
        "deadline": checked("deadline"),
        "priority": PRIORITIES.get(str(raw.get("priority", "")).lower(), "Medium"),
        "related_discussion": str(raw.get("related_discussion") or ""),
        "timestamp": parse_time(raw.get("timestamp", 0)),
    }


async def extract(segments: list[dict], names: dict | None = None) -> list[dict]:
    lines = transcript_lines(segments, names)
    haystack = "\n".join(lines).lower()
    tasks, seen = [], set()
    for part in windows(lines):
        data = await llm.generate_json(
            SYSTEM,
            "List tasks that someone agreed or was asked to do. Copy assigned_to and deadline word for word "
            "from the transcript, or use \"Not specified\". Return "
            '{"tasks":[{"description":str,"assigned_to":str,"deadline":str,"priority":"Low|Medium|High",'
            f'"related_discussion":str,"timestamp":"mm:ss"}}]}}\n\nTRANSCRIPT:\n{part}',
        )
        for raw in data.get("tasks") or []:
            task = verify(raw, haystack) if isinstance(raw, dict) else None
            key = task and re.sub(r"\W+", "", task["description"].lower())
            if task and key not in seen:
                seen.add(key)
                tasks.append(task)
    return tasks
