"""MongoDB access using PyMongo's async client."""
from pymongo import ASCENDING, DESCENDING, AsyncMongoClient

from app.config import get_settings

_client = None
_db = None


def set_db(db) -> None:
    """Used by tests to inject an in-memory database."""
    global _db
    _db = db


def get_db():
    global _client, _db
    if _db is None:
        settings = get_settings()
        _client = AsyncMongoClient(settings.mongodb_uri, serverSelectionTimeoutMS=4000, tz_aware=True)
        _db = _client[settings.mongodb_db]
    return _db


async def ensure_indexes() -> None:
    db = get_db()
    await db.users.create_index("email", unique=True)
    await db.users.create_index("user_id", unique=True)
    await db.recordings.create_index("recording_id", unique=True)
    await db.recordings.create_index([("user_id", ASCENDING), ("created_at", DESCENDING)])
    await db.chunks.create_index([("recording_id", ASCENDING), ("seq", ASCENDING)], unique=True)
    await db.jobs.create_index([("status", ASCENDING), ("created_at", ASCENDING)])
    await db.segments.create_index([("recording_id", ASCENDING), ("start", ASCENDING)])
    for name in ("transcripts", "summaries", "study_materials"):
        await db[name].create_index("recording_id", unique=True)
    await db.tasks.create_index("task_id", unique=True)
    await db.tasks.create_index([("user_id", ASCENDING), ("status", ASCENDING)])
    await db.chat_history.create_index([("user_id", ASCENDING), ("recording_id", ASCENDING)], unique=True)


async def close_db() -> None:
    global _client, _db
    if _client is not None:
        await _client.close()
    _client = _db = None
