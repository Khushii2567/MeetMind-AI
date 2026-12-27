"""Runs transcription and AI jobs outside the request cycle. Run one worker only."""
import asyncio
import logging
import tempfile
from datetime import timedelta
from pathlib import Path

from app.config import get_settings
from app.database import get_db
from app.services import action_extraction, diarization, jobs, llm, storage, study, summarization, transcription
from app.utils import audio_chunking
from app.utils.timestamps import clean, new_id, now

log = logging.getLogger("meetmind.worker")
MAX_ATTEMPTS = 3


class Wait(Exception):
    """The job cannot run yet; this is not a failure."""


async def load_transcript(recording_id: str) -> tuple[list[dict], dict]:
    db = get_db()
    segments = [clean(s) for s in await db.segments.find({"recording_id": recording_id}).sort("start", 1).to_list(None)]
    transcript = await db.transcripts.find_one({"recording_id": recording_id})
    return segments, (transcript or {}).get("speaker_names", {})


async def set_status(recording_id: str, status: str, **extra) -> None:
    await get_db().recordings.update_one({"recording_id": recording_id}, {"$set": {"status": status, **extra}})


async def refresh_full_text(recording_id: str) -> None:
    segments, _ = await load_transcript(recording_id)
    await get_db().transcripts.update_one(
        {"recording_id": recording_id},
        {"$set": {"full_text": " ".join(s["text"] for s in segments)},
         "$setOnInsert": {"transcript_id": new_id(), "speaker_names": {}}},
        upsert=True,
    )


async def transcribe_chunk(job: dict) -> None:
    db = get_db()
    chunk = await db.chunks.find_one({"chunk_id": job["payload"]["chunk_id"]})
    if not chunk or chunk["status"] == "done":
        return
    recording = await db.recordings.find_one({"recording_id": chunk["recording_id"]})
    if not recording:
        return

    def run():
        with storage.open_path(chunk["key"]) as path:
            return transcription.transcribe(path, recording.get("language", "auto")), audio_chunking.duration_of(path)

    segments, seconds = await asyncio.to_thread(run)
    # Replace anything from an earlier attempt, so retries never duplicate text.
    await db.segments.delete_many({"chunk_id": chunk["chunk_id"]})
    docs = [
        {**s, "start": s["start"] + chunk["offset"], "end": s["end"] + chunk["offset"], "segment_id": new_id(),
         "recording_id": chunk["recording_id"], "chunk_id": chunk["chunk_id"], "speaker_id": None}
        for s in segments
    ]
    if docs:
        await db.segments.insert_many(docs)
    await db.chunks.update_one({"chunk_id": chunk["chunk_id"]}, {"$set": {"status": "done", "duration": seconds}})


async def finalize(job: dict) -> None:
    db = get_db()
    rid = job["recording_id"]
    if await db.chunks.count_documents({"recording_id": rid, "status": "pending"}):
        raise Wait()
    chunks = await db.chunks.find({"recording_id": rid}).sort("seq", 1).to_list(None)
    failed = sum(c["status"] == "failed" for c in chunks)
    warning = f"{failed} audio part(s) could not be transcribed. Use Retry." if failed else ""
    segments, _ = await load_transcript(rid)
    duration = max([c["offset"] + c.get("duration", 0) for c in chunks] + [s["end"] for s in segments] + [0])

    names = {}
    if segments and chunks and diarization.available():
        try:
            def run():
                with tempfile.TemporaryDirectory() as tmp:
                    parts = []
                    for chunk in chunks:
                        with storage.open_path(chunk["key"]) as path:
                            local = Path(tmp) / f"{chunk['seq']}{Path(chunk['key']).suffix}"
                            local.write_bytes(Path(path).read_bytes())
                        parts.append((str(local), chunk["offset"]))
                    merged = str(Path(tmp) / "all.wav")
                    audio_chunking.merge_to_wav(parts, merged)
                    return diarization.diarize(merged)

            names = diarization.assign_speakers(segments, await asyncio.to_thread(run))
            for seg in segments:
                await db.segments.update_one({"segment_id": seg["segment_id"]}, {"$set": {"speaker_id": seg["speaker_id"]}})
        except Exception:
            log.exception("Diarization failed")
            warning = (warning + " Speaker labels are unavailable.").strip()

    await refresh_full_text(rid)
    if names:
        await db.transcripts.update_one({"recording_id": rid}, {"$set": {"speaker_names": names}})
    status = "ready" if segments else ("failed" if failed else "empty")
    if status == "empty":
        warning = "No speech was detected."
    await set_status(rid, status, duration=duration, warning=warning)
    if segments and get_settings().llm_configured:
        await jobs.enqueue("summarize", rid, job["user_id"])
        await jobs.enqueue("tasks", rid, job["user_id"])


async def summarize(job: dict) -> None:
    rid = job["recording_id"]
    segments, names = await load_transcript(rid)

    async def progress(value):
        await jobs.update(job["job_id"], progress=value)

    data = await summarization.summarize(segments, names, progress)
    await get_db().summaries.update_one(
        {"recording_id": rid},
        {"$set": {**data, "updated_at": now()}, "$setOnInsert": {"summary_id": new_id()}},
        upsert=True,
    )


async def extract_tasks(job: dict) -> None:
    db = get_db()
    rid = job["recording_id"]
    segments, names = await load_transcript(rid)
    found = await action_extraction.extract(segments, names)
    # Keep tasks the user added, edited or completed.
    untouched = {"recording_id": rid, "source": "ai", "edited": False}
    await db.tasks.delete_many(untouched)
    kept = {t["description"].lower() for t in await db.tasks.find({"recording_id": rid}).to_list(None)}
    docs = [
        {**t, "task_id": new_id(), "recording_id": rid, "user_id": job["user_id"], "status": "Pending",
         "source": "ai", "edited": False, "created_at": now()}
        for t in found if t["description"].lower() not in kept
    ]
    if docs:
        await db.tasks.insert_many(docs)


async def study_material(job: dict) -> None:
    rid = job["recording_id"]
    segments, names = await load_transcript(rid)
    data = await study.generate(job["kind"], segments, names)
    await get_db().study_materials.update_one({"recording_id": rid}, {"$set": {**data, "updated_at": now()}}, upsert=True)


HANDLERS = {"transcribe": transcribe_chunk, "finalize": finalize, "summarize": summarize,
            "tasks": extract_tasks, "notes": study_material, "quiz": study_material}


async def run_once() -> bool:
    job = await jobs.claim()
    if not job:
        return False
    try:
        await HANDLERS[job["kind"]](job)
        await jobs.update(job["job_id"], status="done", progress=1.0, error="")
    except Wait:
        await jobs.requeue(job, 2, job["attempts"])
    except Exception as exc:
        log.exception("Job %s failed", job["kind"])
        attempts = job["attempts"] + 1
        permanent = isinstance(exc, audio_chunking.AudioError) or (isinstance(exc, llm.LLMError) and not exc.retryable)
        if attempts < MAX_ATTEMPTS and not permanent:
            await jobs.requeue(job, 5 * 2**attempts, attempts, str(exc)[:500])
        else:
            await jobs.update(job["job_id"], status="failed", attempts=attempts, error=str(exc)[:500])
            if job["kind"] == "transcribe":
                await get_db().chunks.update_one({"chunk_id": job["payload"]["chunk_id"]}, {"$set": {"status": "failed"}})
    return True


async def apply_retention() -> None:
    days = get_settings().retention_days
    if days <= 0:
        return
    db = get_db()
    old = await db.recordings.find({"created_at": {"$lt": now() - timedelta(days=days)}}).to_list(None)
    for rec in old:
        for chunk in await db.chunks.find({"recording_id": rec["recording_id"]}).to_list(None):
            await asyncio.to_thread(storage.delete, chunk["key"])


async def run_forever() -> None:
    last_cleanup = None
    recovered = False
    while True:
        try:
            if not recovered:
                await jobs.recover()
                recovered = True
            if last_cleanup is None or now() - last_cleanup > timedelta(hours=6):
                await apply_retention()
                last_cleanup = now()
            if not await run_once():
                await asyncio.sleep(1)
        except asyncio.CancelledError:
            raise
        except Exception:
            log.exception("Worker loop error (is MongoDB running?)")
            await asyncio.sleep(5)


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    asyncio.run(run_forever())
