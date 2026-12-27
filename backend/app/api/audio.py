"""Audio upload: live chunks (recording_id + seq) or one complete file."""
import asyncio
import hashlib
import tempfile
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pymongo.errors import DuplicateKeyError

from app.api.recordings import create_recording
from app.config import get_settings
from app.database import get_db
from app.deps import current_user, owned_recording
from app.services import jobs, storage
from app.utils import audio_chunking
from app.utils.timestamps import new_id

router = APIRouter(prefix="/api/audio", tags=["audio"])
ALLOWED = {".webm", ".wav", ".mp3", ".m4a", ".ogg", ".mp4", ".flac", ".aac"}


async def _spool(upload: UploadFile, target: Path, limit_mb: int) -> str:
    """Copy to disk in blocks, enforcing the size limit. Returns a content hash."""
    size, digest = 0, hashlib.sha256()
    with target.open("wb") as out:
        while block := await upload.read(1024 * 1024):
            size += len(block)
            if size > limit_mb * 1024 * 1024:
                raise HTTPException(413, f"File is larger than {limit_mb} MB")
            digest.update(block)
            out.write(block)
    if not size:
        raise HTTPException(400, "The audio is empty")
    return digest.hexdigest()


async def _add_chunk(rec: dict, seq: int, offset: float, path: Path, sha: str) -> bool:
    """Store one chunk and queue it. Returns False for a duplicate."""
    db = get_db()
    rid = rec["recording_id"]
    chunk_id = new_id()
    key = f"{rec['user_id']}/{rid}/{seq:06d}{path.suffix}"
    existing = await db.chunks.find_one({"recording_id": rid, "seq": seq})
    if existing:
        return False
    await asyncio.to_thread(storage.save, key, path)
    try:
        await db.chunks.insert_one({"chunk_id": chunk_id, "recording_id": rid, "seq": seq, "offset": offset,
                                    "key": key, "sha256": sha, "status": "pending"})
    except DuplicateKeyError:
        return False
    await jobs.enqueue("transcribe", rid, rec["user_id"], chunk_id=chunk_id)
    return True


@router.post("/upload")
async def upload(
    file: UploadFile = File(...),
    recording_id: str | None = Form(None),
    seq: int | None = Form(None, ge=0, le=100000),
    start_ms: int = Form(0, ge=0),
    title: str = Form(""),
    recording_type: str = Form("meeting"),
    language: str = Form("auto"),
    consent: bool = Form(False),
    user: dict = Depends(current_user),
):
    s = get_settings()
    suffix = Path(file.filename or "").suffix.lower()
    if suffix not in ALLOWED:
        raise HTTPException(415, f"Unsupported format. Use one of: {', '.join(sorted(ALLOWED))}")
    with tempfile.TemporaryDirectory() as tmp:
        source = Path(tmp) / f"upload{suffix}"
        if recording_id is not None:
            if seq is None:
                raise HTTPException(422, "seq is required for chunk uploads")
            rec = await owned_recording(recording_id, user)
            if rec["status"] not in ("recording", "processing", "ready", "empty", "failed"):
                raise HTTPException(409, "This recording does not accept audio")
            sha = await _spool(file, source, s.max_chunk_mb)
            added = await _add_chunk(rec, seq, start_ms / 1000, source, sha)
            if added and rec["status"] != "recording":  # late chunk after a network outage
                await get_db().recordings.update_one({"recording_id": recording_id}, {"$set": {"status": "processing"}})
                await jobs.enqueue("finalize", recording_id, user["user_id"])
            return {"recording_id": recording_id, "duplicate": not added}

        # Whole-file upload
        if not consent:
            raise HTTPException(400, "Confirm that you have permission to use this audio")
        sha = await _spool(file, source, s.max_upload_mb)
        try:
            pieces = await asyncio.to_thread(audio_chunking.split_to_wav, str(source), Path(tmp), s.file_chunk_seconds)
        except audio_chunking.AudioError as exc:
            raise HTTPException(415, str(exc))
        rec = await create_recording(
            user["user_id"], title=(title or Path(file.filename).stem)[:200],
            recording_type="video" if recording_type == "video" else "meeting",
            source_platform="upload", language=language if language in ("en", "hi") else "auto", source_url="",
        )
        for index, (path, offset, _) in enumerate(pieces):
            await _add_chunk(rec, index, offset, path, sha)
        await get_db().recordings.update_one({"recording_id": rec["recording_id"]}, {"$set": {"status": "processing"}})
        await jobs.enqueue("finalize", rec["recording_id"], user["user_id"])
        return {"recording_id": rec["recording_id"], "duplicate": False}
