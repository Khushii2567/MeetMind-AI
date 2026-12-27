"""A small durable job queue stored in MongoDB."""
from datetime import timedelta

from pymongo import ReturnDocument

from app.database import get_db
from app.utils.timestamps import new_id, now


async def enqueue(kind: str, recording_id: str, user_id: str, unique: bool = True, **payload) -> str:
    db = get_db()
    if unique:
        existing = await db.jobs.find_one(
            {"kind": kind, "recording_id": recording_id, "status": "queued", "payload": payload}
        )
        if existing:
            return existing["job_id"]
    job_id = new_id()
    await db.jobs.insert_one(
        {"job_id": job_id, "kind": kind, "recording_id": recording_id, "user_id": user_id, "payload": payload,
         "status": "queued", "attempts": 0, "progress": 0.0, "error": "", "created_at": now(), "run_after": now()}
    )
    return job_id


async def claim() -> dict | None:
    return await get_db().jobs.find_one_and_update(
        {"status": "queued", "run_after": {"$lte": now()}},
        {"$set": {"status": "running"}},
        sort=[("created_at", 1)],
        return_document=ReturnDocument.AFTER,
    )


async def update(job_id: str, **fields) -> None:
    await get_db().jobs.update_one({"job_id": job_id}, {"$set": fields})


async def requeue(job: dict, seconds: float, attempts: int, error: str = "") -> None:
    await update(job["job_id"], status="queued", attempts=attempts, error=error,
                 run_after=now() + timedelta(seconds=seconds))


async def recover() -> None:
    """Jobs left 'running' by a crash go back to the queue."""
    await get_db().jobs.update_many({"status": "running"}, {"$set": {"status": "queued"}})
