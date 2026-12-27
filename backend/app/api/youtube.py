import asyncio
import logging
import re
from urllib.parse import parse_qs, urlparse

import httpx
from fastapi import APIRouter, Depends, HTTPException

from app.api.recordings import create_recording
from app.database import get_db
from app.deps import current_user, owned_recording
from app.schemas.schemas import YouTubeIn
from app.services import jobs
from app.utils.timestamps import new_id

router = APIRouter(prefix="/api/youtube", tags=["youtube"])
log = logging.getLogger(__name__)


def video_id(url: str) -> str | None:
    parsed = urlparse(url.strip())
    host = (parsed.hostname or "").removeprefix("www.").removeprefix("m.")
    candidate = None
    if host == "youtu.be":
        candidate = parsed.path.strip("/")
    elif host == "youtube.com":
        if parsed.path == "/watch":
            candidate = parse_qs(parsed.query).get("v", [""])[0]
        elif parsed.path.startswith(("/shorts/", "/live/", "/embed/")):
            candidate = parsed.path.split("/")[2]
    return candidate if candidate and re.fullmatch(r"[\w-]{11}", candidate) else None


async def fetch_title(url: str) -> str:
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.get("https://www.youtube.com/oembed", params={"url": url, "format": "json"})
            return response.json()["title"]
    except Exception:
        return "YouTube video"


def fetch_captions(vid: str, language: str) -> list[dict]:
    """Unofficial caption access; it can fail, in which case audio capture is used."""
    from youtube_transcript_api import YouTubeTranscriptApi

    languages = [language] if language != "auto" else ["en", "en-IN", "hi"]
    fetched = YouTubeTranscriptApi().fetch(vid, languages=languages)
    return [{"start": s.start, "end": s.start + s.duration, "text": s.text.strip()} for s in fetched if s.text.strip()]


@router.post("/analyze", status_code=201)
async def analyze(body: YouTubeIn, user: dict = Depends(current_user)):
    vid = video_id(body.url)
    if not vid:
        raise HTTPException(422, "Enter a valid YouTube video link")
    url = f"https://www.youtube.com/watch?v={vid}"
    captions = []
    if body.use_captions:
        try:
            captions = await asyncio.to_thread(fetch_captions, vid, body.language)
        except Exception as exc:
            log.info("Captions unavailable for %s: %s", vid, exc)
    rec = await create_recording(
        user["user_id"], title=await fetch_title(url), recording_type="video", source_platform="youtube",
        source_url=url, language=body.language,
    )
    rid = rec["recording_id"]
    db = get_db()
    if captions:
        await db.segments.insert_many(
            [{**c, "segment_id": new_id(), "recording_id": rid, "chunk_id": None, "speaker_id": None, "confidence": None}
             for c in captions]
        )
        await db.recordings.update_one({"recording_id": rid}, {"$set": {"status": "processing"}})
        await jobs.enqueue("finalize", rid, user["user_id"])
    else:
        await db.recordings.update_one({"recording_id": rid}, {"$set": {"status": "awaiting_audio"}})
    return {"recording_id": rid, "title": rec["title"], "url": url, "source": "captions" if captions else "audio"}


@router.get("/{recording_id}")
async def get_video(rec: dict = Depends(owned_recording)):
    if rec.get("source_platform") != "youtube":
        raise HTTPException(404, "Not a YouTube recording")
    return rec
