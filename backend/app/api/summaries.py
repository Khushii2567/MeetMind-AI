"""AI generation endpoints. They queue a job and return immediately."""
from fastapi import APIRouter, Depends, HTTPException

from app.config import get_settings
from app.database import get_db
from app.deps import owned_recording
from app.services import jobs

router = APIRouter(prefix="/api/ai", tags=["ai"])


async def _queue(kind: str, rec: dict) -> dict:
    if not get_settings().llm_configured:
        raise HTTPException(503, "No AI key is configured. Add one to backend/.env and restart the backend.")
    if not await get_db().segments.count_documents({"recording_id": rec["recording_id"]}):
        raise HTTPException(409, "There is no transcript yet")
    return {"job_id": await jobs.enqueue(kind, rec["recording_id"], rec["user_id"]), "status": "queued"}


@router.post("/summarize/{recording_id}", status_code=202)
async def summarize(rec: dict = Depends(owned_recording)):
    return await _queue("summarize", rec)


@router.post("/extract-tasks/{recording_id}", status_code=202)
async def extract_tasks(rec: dict = Depends(owned_recording)):
    return await _queue("tasks", rec)


@router.post("/generate-notes/{recording_id}", status_code=202)
async def notes(rec: dict = Depends(owned_recording)):
    return await _queue("notes", rec)


@router.post("/generate-quiz/{recording_id}", status_code=202)
async def quiz(rec: dict = Depends(owned_recording)):
    return await _queue("quiz", rec)
