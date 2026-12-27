"""Speech to text with faster-whisper."""
import math
import threading

from app.config import get_settings

LANGUAGES = {"en", "hi"}
_model = None
_lock = threading.Lock()


def _get_model():
    global _model
    with _lock:
        if _model is None:
            from faster_whisper import WhisperModel

            s = get_settings()
            _model = WhisperModel(s.whisper_model, device=s.whisper_device, compute_type=s.whisper_compute_type)
    return _model


def transcribe(path: str, language: str = "auto") -> list[dict]:
    """Return segments with times relative to the start of this file.

    confidence is exp(avg_logprob): a rough indicator, not a calibrated probability.
    """
    segments, _ = _get_model().transcribe(
        path,
        language=language if language in LANGUAGES else None,
        vad_filter=True,  # skips silence and reduces hallucinated text
        beam_size=5,
        condition_on_previous_text=False,
    )
    return [
        {
            "start": float(s.start),
            "end": float(s.end),
            "text": s.text.strip(),
            "confidence": round(min(1.0, math.exp(s.avg_logprob)), 3),
        }
        for s in segments
        if s.text.strip()
    ]
