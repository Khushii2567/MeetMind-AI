from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.database import get_db
from app.utils.security import decode_token

bearer = HTTPBearer(auto_error=False)


async def current_user(creds: HTTPAuthorizationCredentials | None = Depends(bearer)) -> dict:
    user_id = decode_token(creds.credentials) if creds else None
    user = await get_db().users.find_one({"user_id": user_id}) if user_id else None
    if not user:
        raise HTTPException(401, "Please log in")
    return user


async def owned_recording(recording_id: str, user: dict = Depends(current_user)) -> dict:
    """404 for both missing and other users' recordings."""
    rec = await get_db().recordings.find_one({"recording_id": recording_id, "user_id": user["user_id"]})
    if not rec:
        raise HTTPException(404, "Recording not found")
    rec.pop("_id", None)
    return rec
