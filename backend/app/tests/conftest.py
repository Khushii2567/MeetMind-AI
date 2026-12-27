import hashlib
import io
import math
import os
import wave

os.environ.update(JWT_SECRET="test-secret-test-secret-test-secret-123", GEMINI_API_KEY="", RUN_WORKER_IN_API="false")

import pytest
from fastapi.testclient import TestClient
from mongomock_motor import AsyncMongoMockClient

from app import database
from app.config import get_settings
from app.services import embedding, rag, transcription


def fake_embed(texts):
    """Bag-of-words hashing: deterministic and needs no model download."""
    out = []
    for text in texts:
        vec = [0.0] * 64
        for word in text.lower().split():
            vec[int(hashlib.md5(word.strip(".,?!").encode()).hexdigest(), 16) % 64] += 1
        norm = math.sqrt(sum(x * x for x in vec)) or 1
        out.append([x / norm for x in vec])
    return out


def make_wav(seconds=2.0, rate=16000) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(b"\x01\x00" * int(seconds * rate))
    return buf.getvalue()


@pytest.fixture(autouse=True)
def isolated(tmp_path, monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "storage_path", str(tmp_path / "audio"))
    monkeypatch.setattr(settings, "chroma_path", str(tmp_path / "chroma"))
    monkeypatch.setattr(embedding, "embed", fake_embed)
    monkeypatch.setattr(
        transcription, "transcribe",
        lambda path, language="auto": [{"start": 0.0, "end": 1.0, "text": "Ravi will send the report by Friday.", "confidence": 0.9}],
    )
    rag.reset_client()
    database.set_db(AsyncMongoMockClient(tz_aware=True)["test"])
    yield
    database.set_db(None)


@pytest.fixture
def client():
    from app.main import app

    with TestClient(app) as c:
        yield c


def signup(client, email="a@example.com"):
    r = client.post("/api/auth/register", json={"name": "Asha", "email": email, "password": "password123"})
    assert r.status_code == 201, r.text
    return {"Authorization": f"Bearer {r.json()['token']}"}
