import asyncio

from fastapi import APIRouter, Depends, HTTPException

from app.database import get_db
from app.deps import current_user, owned_recording
from app.schemas.schemas import StartRecording, StopRecording
from app.services import jobs, rag, storage
from app.utils.timestamps import clean, new_id, now
from app.workers.processing_worker import load_transcript

router = APIRouter(prefix="/api/recordings", tags=["recordings"])


async def create_recording(user_id: str, **fields) -> dict:
    rec = {"recording_id": new_id(), "user_id": user_id, "duration": 0, "status": "recording",
           "warning": "", "created_at": now(), **fields}
    rec["title"] = rec.get("title") or f"{rec['recording_type'].title()} {now():%d %b %Y %H:%M} UTC"
    await get_db().recordings.insert_one(dict(rec))
    return rec


@router.post("/start", status_code=201)
async def start(body: StartRecording, user: dict = Depends(current_user)):
    if not body.consent:
        raise HTTPException(400, "Confirm that you have permission to record before starting")
    data = body.model_dump(exclude={"consent"})
    if body.source_url:
        waiting = await get_db().recordings.find_one(
            {"user_id": user["user_id"], "source_url": body.source_url, "status": "awaiting_audio"}
        )
        if waiting:
            await get_db().recordings.update_one(
                {"recording_id": waiting["recording_id"]}, {"$set": {"status": "recording"}}
            )
            return clean({**waiting, "status": "recording"})
    return await create_recording(user["user_id"], **data)


@router.post("/stop")
async def stop(body: StopRecording, user: dict = Depends(current_user)):
    rec = await owned_recording(body.recording_id, user)
    if rec["status"] == "recording":
        await get_db().recordings.update_one({"recording_id": rec["recording_id"]}, {"$set": {"status": "processing"}})
        await jobs.enqueue("finalize", rec["recording_id"], user["user_id"])
    return {"recording_id": rec["recording_id"], "status": "processing" if rec["status"] == "recording" else rec["status"]}


@router.get("")
async def list_recordings(recording_type: str | None = None, user: dict = Depends(current_user)):
    query = {"user_id": user["user_id"]}
    if recording_type:
        query["recording_type"] = recording_type
    return [clean(r) for r in await get_db().recordings.find(query).sort("created_at", -1).to_list(500)]


@router.get("/{recording_id}")
async def get_recording(rec: dict = Depends(owned_recording)):
    return rec


@router.get("/{recording_id}/results")
async def results(rec: dict = Depends(owned_recording)):
    db = get_db()
    rid = rec["recording_id"]
    segments, names = await load_transcript(rid)
    jobs_list = await db.jobs.find({"recording_id": rid, "kind": {"$ne": "transcribe"}}).sort("created_at", 1).to_list(None)
    return {
        "recording": rec,
        "segments": segments,
        "speaker_names": names,
        "summary": clean(await db.summaries.find_one({"recording_id": rid})),
        "study": clean(await db.study_materials.find_one({"recording_id": rid})),
        "tasks": [clean(t) for t in await db.tasks.find({"recording_id": rid}).sort("timestamp", 1).to_list(None)],
        "jobs": {j["kind"]: {"status": j["status"], "progress": j["progress"], "error": j["error"]} for j in jobs_list},
        "chunks": {
            "total": await db.chunks.count_documents({"recording_id": rid}),
            "done": await db.chunks.count_documents({"recording_id": rid, "status": "done"}),
        },
    }


@router.post("/{recording_id}/retry")
async def retry(rec: dict = Depends(owned_recording)):
    db = get_db()
    rid = rec["recording_id"]
    failed = await db.chunks.find({"recording_id": rid, "status": "failed"}).to_list(None)
    for chunk in failed:
        await db.chunks.update_one({"chunk_id": chunk["chunk_id"]}, {"$set": {"status": "pending"}})
        await jobs.enqueue("transcribe", rid, rec["user_id"], chunk_id=chunk["chunk_id"])
    await db.recordings.update_one({"recording_id": rid}, {"$set": {"status": "processing", "warning": ""}})
    await jobs.enqueue("finalize", rid, rec["user_id"])
    return {"retried": len(failed)}


async def delete_recording_data(recording_id: str) -> None:
    db = get_db()
    for chunk in await db.chunks.find({"recording_id": recording_id}).to_list(None):
        await asyncio.to_thread(storage.delete, chunk["key"])
    for name in ("chunks", "jobs", "segments", "transcripts", "summaries", "study_materials", "tasks",
                 "chat_history", "recordings"):
        await db[name].delete_many({"recording_id": recording_id})
    try:
        await asyncio.to_thread(rag.delete, recording_id)
    except ImportError:
        pass


@router.delete("/{recording_id}", status_code=204)
async def delete(rec: dict = Depends(owned_recording)):
    await delete_recording_data(rec["recording_id"])
