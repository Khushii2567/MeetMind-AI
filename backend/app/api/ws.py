"""Live transcript and progress. The client sends its token as the first message."""
import asyncio

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from app.database import get_db
from app.utils.security import decode_token
from app.utils.timestamps import clean

router = APIRouter()


@router.websocket("/ws/transcription/{recording_id}")
async def transcription_socket(ws: WebSocket, recording_id: str):
    await ws.accept()
    try:
        first = await asyncio.wait_for(ws.receive_json(), timeout=10)
        user_id = decode_token(str(first.get("token", "")))
        db = get_db()
        if not user_id or not await db.recordings.find_one({"recording_id": recording_id, "user_id": user_id}):
            await ws.close(code=4401)
            return
        sent: dict[str, str] = {}
        last_state = None
        while True:
            rec = await db.recordings.find_one({"recording_id": recording_id})
            if not rec:
                break
            for seg in await db.segments.find({"recording_id": recording_id}).sort("start", 1).to_list(None):
                if sent.get(seg["segment_id"]) != seg["text"]:
                    sent[seg["segment_id"]] = seg["text"]
                    await ws.send_json({"type": "segment", "segment": clean(seg)})
            total = await db.chunks.count_documents({"recording_id": recording_id})
            done = await db.chunks.count_documents({"recording_id": recording_id, "status": "done"})
            state = (rec["status"], done, total, rec.get("warning", ""))
            if state != last_state:
                last_state = state
                await ws.send_json({"type": "status", "status": state[0], "done": done, "total": total})
                if state[3]:
                    await ws.send_json({"type": "error", "message": state[3]})
            else:
                await ws.send_json({"type": "ping"})
            await asyncio.sleep(1.5)
        await ws.close()
    except (WebSocketDisconnect, asyncio.TimeoutError, RuntimeError, ValueError):
        pass
