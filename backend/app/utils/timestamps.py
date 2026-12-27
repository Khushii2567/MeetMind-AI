import uuid
from datetime import datetime, timezone


def now() -> datetime:
    return datetime.now(timezone.utc)


def new_id() -> str:
    return uuid.uuid4().hex


def fmt(seconds: float) -> str:
    s = max(0, int(seconds))
    h, m, s = s // 3600, (s % 3600) // 60, s % 60
    return f"{h}:{m:02d}:{s:02d}" if h else f"{m:02d}:{s:02d}"


def clean(doc):
    """Remove Mongo's internal _id so documents are JSON serialisable."""
    if doc:
        doc.pop("_id", None)
    return doc
