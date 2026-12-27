from fastapi import APIRouter, Depends, HTTPException

from app.database import get_db
from app.deps import current_user, owned_recording
from app.schemas.schemas import SegmentEdit, SpeakerNames
from app.workers.processing_worker import refresh_full_text

router = APIRouter(prefix="/api", tags=["transcripts"])


@router.patch("/transcripts/segments/{segment_id}")
async def edit_segment(segment_id: str, body: SegmentEdit, user: dict = Depends(current_user)):
    segment = await get_db().segments.find_one({"segment_id": segment_id})
    if not segment:
        raise HTTPException(404, "Segment not found")
    await owned_recording(segment["recording_id"], user)
    await get_db().segments.update_one({"segment_id": segment_id}, {"$set": {"text": body.text.strip()}})
    await refresh_full_text(segment["recording_id"])
    return {"ok": True}


@router.patch("/recordings/{recording_id}/speakers")
async def rename_speakers(body: SpeakerNames, rec: dict = Depends(owned_recording)):
    db = get_db()
    transcript = await db.transcripts.find_one({"recording_id": rec["recording_id"]})
    current = (transcript or {}).get("speaker_names", {})
    current.update({k: v.strip()[:60] for k, v in body.names.items() if k in current and v.strip()})
    if transcript:
        await db.transcripts.update_one({"recording_id": rec["recording_id"]}, {"$set": {"speaker_names": current}})
    return {"speaker_names": current}
