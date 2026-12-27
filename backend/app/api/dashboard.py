from datetime import timedelta

from fastapi import APIRouter, Depends

from app.config import get_settings
from app.database import get_db
from app.deps import current_user
from app.services import diarization
from app.utils.timestamps import clean, now

router = APIRouter(prefix="/api", tags=["dashboard"])


@router.get("/dashboard")
async def dashboard(user: dict = Depends(current_user)):
    db = get_db()
    query = {"user_id": user["user_id"]}
    recordings = [clean(r) for r in await db.recordings.find(query).sort("created_at", -1).to_list(None)]
    pending = await db.tasks.find({**query, "status": "Pending"}).sort("created_at", -1).to_list(6)
    today = now().date()
    weekly = []
    for back in range(6, -1, -1):
        day = today - timedelta(days=back)
        same = [r for r in recordings if r["created_at"].date() == day]
        weekly.append({"day": day.strftime("%a"), "recordings": len(same),
                       "minutes": round(sum(r["duration"] for r in same) / 60, 1)})
    return {
        "meetings": sum(r["recording_type"] == "meeting" for r in recordings),
        "videos": sum(r["recording_type"] == "video" for r in recordings),
        "hours": round(sum(r["duration"] for r in recordings) / 3600, 2),
        "tasks": await db.tasks.count_documents(query),
        "recent": recordings[:5],
        "pending": [clean(t) for t in pending],
        "weekly": weekly,
    }


@router.get("/status")
async def status(user: dict = Depends(current_user)):
    s = get_settings()
    return {"llm_provider": s.llm_provider, "llm_configured": s.llm_configured, "whisper_model": s.whisper_model,
            "diarization": diarization.available(), "retention_days": s.retention_days}
