import asyncio

from app.tests.conftest import make_wav, signup
from app.workers.processing_worker import run_once


def drain(client):
    async def work():
        for _ in range(50):
            if not await run_once():
                return

    client.portal.call(work)


def start(client, headers):
    r = client.post("/api/recordings/start", headers=headers, json={"consent": True, "title": "Standup"})
    assert r.status_code == 201
    return r.json()["recording_id"]


def send(client, headers, rid, seq, start_ms):
    return client.post("/api/audio/upload", headers=headers, data={"recording_id": rid, "seq": seq, "start_ms": start_ms},
                       files={"file": ("c.wav", make_wav(), "audio/wav")})


def test_consent_is_required(client):
    assert client.post("/api/recordings/start", headers=signup(client), json={}).status_code == 400


def test_chunks_to_transcript_without_duplicates(client):
    headers = signup(client)
    rid = start(client, headers)
    assert send(client, headers, rid, 0, 0).json()["duplicate"] is False
    assert send(client, headers, rid, 0, 0).json()["duplicate"] is True
    send(client, headers, rid, 1, 15000)
    client.post("/api/recordings/stop", headers=headers, json={"recording_id": rid})
    drain(client)
    data = client.get(f"/api/recordings/{rid}/results", headers=headers).json()
    assert data["recording"]["status"] == "ready"
    assert [s["start"] for s in data["segments"]] == [0.0, 15.0]
    assert data["recording"]["duration"] == 17


def test_edit_chat_delete_and_isolation(client):
    headers = signup(client)
    other = signup(client, "b@example.com")
    rid = start(client, headers)
    send(client, headers, rid, 0, 0)
    client.post("/api/recordings/stop", headers=headers, json={"recording_id": rid})
    drain(client)
    seg = client.get(f"/api/recordings/{rid}/results", headers=headers).json()["segments"][0]
    url = f"/api/transcripts/segments/{seg['segment_id']}"
    assert client.patch(url, headers=other, json={"text": "x"}).status_code == 404
    assert client.patch(url, headers=headers, json={"text": "Ravi sends it Monday"}).status_code == 200
    assert client.get(f"/api/recordings/{rid}", headers=other).status_code == 404
    reply = client.post(f"/api/ai/chat/{rid}", headers=headers, json={"question": "When does Ravi send it?"}).json()
    assert reply["ai"] is False and "Monday" in reply["references"][0]["text"]
    assert client.post(f"/api/ai/summarize/{rid}", headers=headers).status_code == 503
    assert client.delete(f"/api/recordings/{rid}", headers=headers).status_code == 204
    assert client.get("/api/recordings", headers=headers).json() == []


def test_file_upload_validation_and_demo(client):
    headers = signup(client)
    bad = client.post("/api/audio/upload", headers=headers, data={"consent": "true"}, files={"file": ("a.exe", b"x")})
    assert bad.status_code == 415
    broken = client.post("/api/audio/upload", headers=headers, data={"consent": "true"}, files={"file": ("a.mp3", b"not audio")})
    assert broken.status_code == 415
    good = client.post("/api/audio/upload", headers=headers, data={"consent": "true"}, files={"file": ("a.wav", make_wav(3))})
    assert good.status_code == 200
    drain(client)
    assert client.post("/api/demo", headers=headers).status_code == 201
    stats = client.get("/api/dashboard", headers=headers).json()
    assert stats["meetings"] == 2 and stats["tasks"] == 2


def test_tasks_crud(client):
    headers = signup(client)
    rid = start(client, headers)
    task = client.post("/api/tasks", headers=headers, json={"recording_id": rid, "description": "Write tests"}).json()
    url = f"/api/tasks/{task['task_id']}"
    assert client.patch(url, headers=headers, json={"status": "Completed"}).json()["status"] == "Completed"
    assert client.delete(url, headers=headers).status_code == 204
    assert client.delete(url, headers=headers).status_code == 404


def test_websocket_streams_status(client):
    headers = signup(client)
    rid = start(client, headers)
    with client.websocket_connect(f"/ws/transcription/{rid}") as ws:
        ws.send_json({"token": headers["Authorization"].split()[1]})
        assert ws.receive_json() == {"type": "status", "status": "recording", "done": 0, "total": 0}
