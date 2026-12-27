from fastapi import APIRouter, Depends, HTTPException
from pymongo.errors import DuplicateKeyError

from app.database import get_db
from app.deps import current_user
from app.schemas.schemas import Login, Register
from app.utils.security import create_token, hash_password, verify_password
from app.utils.timestamps import new_id, now

router = APIRouter(prefix="/api/auth", tags=["auth"])


def public(user: dict) -> dict:
    return {k: user[k] for k in ("user_id", "name", "email")}


@router.post("/register", status_code=201)
async def register(body: Register):
    email = body.email.lower()
    db = get_db()
    if await db.users.find_one({"email": email}):
        raise HTTPException(409, "That email is already registered")
    user = {"user_id": new_id(), "name": body.name.strip(), "email": email,
            "password_hash": hash_password(body.password), "created_at": now()}
    try:
        await db.users.insert_one(dict(user))
    except DuplicateKeyError:
        raise HTTPException(409, "That email is already registered")
    return {"token": create_token(user["user_id"]), "user": public(user)}


@router.post("/login")
async def login(body: Login):
    user = await get_db().users.find_one({"email": body.email.lower()})
    if not user or not verify_password(body.password, user["password_hash"]):
        raise HTTPException(401, "Wrong email or password")
    return {"token": create_token(user["user_id"]), "user": public(user)}


@router.get("/me")
async def me(user: dict = Depends(current_user)):
    return public(user)
