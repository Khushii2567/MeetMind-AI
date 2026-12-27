"""Optional speaker labels with pyannote.audio. Never guesses names."""
import logging

from app.config import get_settings

log = logging.getLogger(__name__)
_pipeline = None


def available() -> bool:
    s = get_settings()
    return s.enable_diarization and bool(s.hf_token)


def diarize(wav_path: str) -> list[tuple[float, float, str]]:
    global _pipeline
    import wave

    import numpy as np
    import torch
    from pyannote.audio import Pipeline

    if _pipeline is None:
        _pipeline = Pipeline.from_pretrained(
            "pyannote/speaker-diarization-community-1", token=get_settings().hf_token
        )
        if torch.cuda.is_available():
            _pipeline.to(torch.device("cuda"))
    # Passing a waveform avoids pyannote's own audio decoder.
    with wave.open(wav_path, "rb") as w:
        data = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768
        rate = w.getframerate()
    output = _pipeline({"waveform": torch.from_numpy(data).unsqueeze(0), "sample_rate": rate})
    annotation = getattr(output, "exclusive_speaker_diarization", output)
    return [(t.start, t.end, label) for t, _, label in annotation.itertracks(yield_label=True)]


def assign_speakers(segments: list[dict], turns: list[tuple[float, float, str]]) -> dict[str, str]:
    """Set speaker_id on each segment by largest time overlap; return default names."""
    ids: dict[str, str] = {}
    for seg in segments:
        overlap: dict[str, float] = {}
        for start, end, label in turns:
            common = min(seg["end"], end) - max(seg["start"], start)
            if common > 0:
                overlap[label] = overlap.get(label, 0) + common
        if not overlap:
            seg["speaker_id"] = None
            continue
        best = max(overlap, key=overlap.get)
        ids.setdefault(best, f"S{len(ids) + 1}")
        seg["speaker_id"] = ids[best]
    return {sid: f"Speaker {sid[1:]}" for sid in ids.values()}
