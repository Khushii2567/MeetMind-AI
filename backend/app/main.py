import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pymongo.errors import PyMongoError

from app.api import audio, auth, chatbot, dashboard, demo, recordings, summaries, tasks, transcription, ws, youtube
from app.config import get_settings
from app.database import close_db, ensure_indexes
from app.workers.processing_worker import run_forever

logging.basicConfig(level=logging.INFO)
log = logging.getLogger("meetmind")


@asynccontextmanager
async def lifespan(app: FastAPI):
    s = get_settings()
    if len(s.jwt_secret) < 32 or s.jwt_secret.startswith("change-me"):
        raise RuntimeError("Set JWT_SECRET in backend/.env to a random string of at least 32 characters")
    try:
        await ensure_indexes()
    except PyMongoError as exc:
        log.error("Cannot reach MongoDB: %s", exc)
    if not s.llm_configured:
        log.warning("No LLM key: transcription works, AI features are disabled")
    worker = asyncio.create_task(run_forever()) if s.run_worker_in_api else None
    yield
    if worker:
        worker.cancel()
    await close_db()


app = FastAPI(title="MeetMind AI", version="1.0.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in get_settings().cors_origins.split(",")],
    allow_origin_regex=r"chrome-extension://[a-p]{32}",
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(PyMongoError)
async def database_error(request: Request, exc: PyMongoError):
    log.error("Database error: %s", exc)
    return JSONResponse({"detail": "Database unavailable. Check that MongoDB is running."}, status_code=503)


for module in (auth, recordings, audio, transcription, summaries, tasks, chatbot, youtube, dashboard, demo, ws):
    app.include_router(module.router)


@app.get("/health")
async def health():
    return {"ok": True}
