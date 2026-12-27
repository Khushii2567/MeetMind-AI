from fastapi import APIRouter, Depends, HTTPException

from app.database import get_db
from app.deps import current_user, owned_recording
from app.schemas.schemas import ChatIn
from app.services import llm, rag
from app.utils.timestamps import new_id
from app.workers.processing_worker import load_transcript

router = APIRouter(prefix="/api/ai/chat", tags=["chat"])


@router.get("/{recording_id}")
async def history(rec: dict = Depends(owned_recording)):
    doc = await get_db().chat_history.find_one({"recording_id": rec["recording_id"], "user_id": rec["user_id"]})
    return {"messages": (doc or {}).get("messages", [])}


@router.post("/{recording_id}")
async def chat(body: ChatIn, rec: dict = Depends(owned_recording), user: dict = Depends(current_user)):
    db = get_db()
    rid = rec["recording_id"]
    segments, names = await load_transcript(rid)
    if not segments:
        raise HTTPException(409, "There is no transcript yet")
    summary = await db.summaries.find_one({"recording_id": rid}) or {}
    tasks = await db.tasks.find({"recording_id": rid}).to_list(None)
    context = "\n".join(
        [summary.get("executive_summary", ""), "Decisions: " + "; ".join(map(str, summary.get("decisions", []))),
         "Key points: " + "; ".join(map(str, summary.get("key_points", [])))]
        + [f"Task: {t['description']} | {t['assigned_to']} | {t['deadline']}" for t in tasks]
    )
    key = {"recording_id": rid, "user_id": user["user_id"]}
    past = (await db.chat_history.find_one(key) or {}).get("messages", [])
    try:
        result = await rag.answer(rid, user["user_id"], user["name"], segments, names, body.question, context, past)
    except llm.LLMError as exc:
        raise HTTPException(429 if "429" in str(exc) else 502, str(exc))
    messages = past + [
        {"role": "user", "content": body.question},
        {"role": "assistant", "content": result["answer"], "references": result["references"]},
    ]
    await db.chat_history.update_one(
        key, {"$set": {"messages": messages[-100:]}, "$setOnInsert": {"chat_id": new_id()}}, upsert=True
    )
    return result
