import pytest

from app.api.youtube import video_id
from app.services import action_extraction, llm, rag, summarization
from app.services.diarization import assign_speakers
from app.utils.audio_chunking import AudioError, merge_to_wav, duration_of, split_to_wav
from app.tests.conftest import make_wav


def seg(start, text):
    return {"start": start, "end": start + 4, "text": text}


def test_split_and_merge_audio(tmp_path):
    source = tmp_path / "a.wav"
    source.write_bytes(make_wav(5, rate=8000))
    pieces = split_to_wav(str(source), tmp_path, 2)
    assert [round(p[2]) for p in pieces] == [2, 2, 1]
    merged = tmp_path / "m.wav"
    merge_to_wav([(str(pieces[0][0]), 0), (str(pieces[1][0]), 3)], str(merged))
    assert round(duration_of(str(merged))) == 5


def test_empty_audio_rejected(tmp_path):
    source = tmp_path / "e.wav"
    source.write_bytes(make_wav(0))
    with pytest.raises(AudioError):
        split_to_wav(str(source), tmp_path, 2)


def test_invented_assignee_and_deadline_are_removed():
    task = action_extraction.verify(
        {"description": "Send report", "assigned_to": "Priya", "deadline": "Friday", "priority": "high", "timestamp": "01:05"},
        "[00:01] ravi will send the report by friday",
    )
    assert task["assigned_to"] == "Not specified"
    assert task["deadline"] == "Friday" and task["priority"] == "High" and task["timestamp"] == 65


async def test_long_transcripts_are_summarised_hierarchically(monkeypatch):
    calls = []

    async def fake(system, prompt):
        calls.append(prompt)
        return {"executive_summary": "ok"}

    monkeypatch.setattr(llm, "generate_json", fake)
    result = await summarization.summarize([seg(i, "word " * 100) for i in range(150)])
    assert result["executive_summary"] == "ok" and len(calls) > 7


async def test_retrieval_is_scoped_and_relevant():
    a = [seg(0, "The deadline is Friday. " * 40), seg(10, "Lunch was pizza and pasta. " * 40)]
    hits = await rag.retrieve("r1", "u1", a, {}, "when is the deadline friday", k=1)
    assert "deadline" in hits[0]["text"]
    await rag.retrieve("r2", "u2", [seg(0, "secret other recording")], {}, "secret")
    hits = await rag.retrieve("r1", "u1", a, {}, "secret other recording", k=5)
    assert all("secret" not in h["text"] for h in hits)


def test_speaker_assignment_does_not_invent():
    segments = [seg(0, "a"), seg(10, "b"), seg(100, "c")]
    names = assign_speakers(segments, [(0, 5, "X"), (9, 15, "Y")])
    assert [s["speaker_id"] for s in segments] == ["S1", "S2", None]
    assert names == {"S1": "Speaker 1", "S2": "Speaker 2"}


def test_youtube_urls():
    assert video_id("https://youtu.be/dQw4w9WgXcQ") == "dQw4w9WgXcQ"
    assert video_id("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=2") == "dQw4w9WgXcQ"
    assert video_id("https://evil.com/watch?v=dQw4w9WgXcQ") is None
