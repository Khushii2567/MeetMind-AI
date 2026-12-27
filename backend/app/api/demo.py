"""Demo mode: a fixed, clearly labelled sample. No paid API calls, no AI is run."""
from fastapi import APIRouter, Depends

from app.api.recordings import create_recording
from app.database import get_db
from app.deps import current_user
from app.utils.timestamps import new_id, now

router = APIRouter(prefix="/api/demo", tags=["demo"])

LINES = [
    (0, "S1", "Good morning. Today we will plan the final year project demo."),
    (7, "S2", "The backend login and upload APIs are working, but transcription is still slow on my laptop."),
    (16, "S1", "Let us switch to the small Whisper model for the demo."),
    (23, "S3", "I will prepare the project presentation by Friday."),
    (30, "S2", "I will test audio capture on Google Meet before Wednesday. It is high priority."),
    (39, "S1", "We decided to show the YouTube assistant first and the meeting assistant second."),
    (48, "S3", "One open question is whether speaker labels will be ready in time."),
]


@router.post("", status_code=201)
async def seed(user: dict = Depends(current_user)):
    db = get_db()
    rec = await create_recording(user["user_id"], title="DEMO: Project planning meeting", recording_type="meeting",
                                 source_platform="demo", language="en", source_url="")
    rid = rec["recording_id"]
    await db.recordings.update_one({"recording_id": rid}, {"$set": {"status": "ready", "duration": 56}})
    await db.segments.insert_many([
        {"segment_id": new_id(), "recording_id": rid, "chunk_id": None, "start": start,
         "end": start + 6, "speaker_id": who, "text": text, "confidence": None}
        for start, who, text in LINES
    ])
    await db.transcripts.insert_one({"transcript_id": new_id(), "recording_id": rid,
                                     "speaker_names": {f"S{i}": f"Speaker {i}" for i in (1, 2, 3)},
                                     "full_text": " ".join(x[2] for x in LINES)})
    await db.summaries.insert_one({
        "summary_id": new_id(), "recording_id": rid, "updated_at": now(),
        "executive_summary": "Pre-written demo summary: the team planned the final year project demo.",
        "detailed_summary": "The team reviewed backend progress, chose the small Whisper model and assigned two tasks.",
        "key_points": ["Login and upload APIs work", "Transcription is slow on one laptop"],
        "decisions": ["Use the small Whisper model", "Show the YouTube assistant first"],
        "problems": ["Slow transcription"], "solutions": ["Use the small model"],
        "unresolved_questions": ["Will speaker labels be ready in time?"],
        "deadlines": ["Presentation: Friday", "Meet capture test: before Wednesday"],
        "takeaways": ["Demo order is fixed"], "chapters": [{"title": "Planning", "start": "00:00", "summary": "Demo plan"}],
    })
    await db.tasks.insert_many([
        {"task_id": new_id(), "recording_id": rid, "user_id": user["user_id"], "description": d, "assigned_to": who,
         "deadline": due, "priority": p, "status": "Pending", "source": "ai", "edited": True,
         "related_discussion": "Demo planning", "timestamp": t, "created_at": now()}
        for d, who, due, p, t in [("Prepare the project presentation", "Speaker 3", "Friday", "Medium", 23),
                                  ("Test audio capture on Google Meet", "Speaker 2", "Wednesday", "High", 30)]
    ])
    await db.study_materials.insert_one({
        "recording_id": rid, "notes": [{"heading": "Demo plan", "points": ["YouTube first", "Meeting second"]}],
        "concepts": [{"term": "Whisper", "definition": "A speech-to-text model", "explanation": "Turns audio into text"}],
        "formulas": [], "terminology": ["diarization"],
        "questions": [{"question": "Which model was chosen?", "answer": "The small Whisper model"}],
        "mcqs": [{"question": "When is the presentation due?", "options": ["Monday", "Wednesday", "Friday", "Sunday"],
                  "answer_index": 2, "explanation": "Stated at 00:23"}],
        "flashcards": [{"front": "What is shown first?", "back": "The YouTube assistant"}],
    })
    return {"recording_id": rid}
