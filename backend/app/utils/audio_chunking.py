"""Stream audio with PyAV so long files never sit in memory as a whole."""
import wave
from collections.abc import Iterator
from pathlib import Path

import av
import numpy as np

RATE = 16000


class AudioError(ValueError):
    pass


def iter_pcm(path: str) -> Iterator[np.ndarray]:
    """Yield mono 16 kHz int16 blocks from any format FFmpeg understands."""
    try:
        with av.open(path) as container:
            if not container.streams.audio:
                raise AudioError("The file has no audio track")
            resampler = av.AudioResampler(format="s16", layout="mono", rate=RATE)
            for frame in container.decode(container.streams.audio[0]):
                for out in resampler.resample(frame):
                    yield out.to_ndarray().reshape(-1)
            for out in resampler.resample(None):
                yield out.to_ndarray().reshape(-1)
    except AudioError:
        raise
    except Exception as exc:  # PyAV raises many different error types
        raise AudioError(f"Unsupported or damaged audio: {exc}") from exc


def _write_wav(path: Path, samples: np.ndarray) -> None:
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(samples.astype(np.int16).tobytes())


def split_to_wav(path: str, out_dir: Path, seconds: int) -> list[tuple[Path, float, float]]:
    """Split into WAV pieces. Returns (path, offset_seconds, duration_seconds)."""
    size = RATE * seconds
    pieces, buf, buffered, offset = [], [], 0, 0

    def flush(samples):
        nonlocal offset
        target = out_dir / f"part{len(pieces):05d}.wav"
        _write_wav(target, samples)
        pieces.append((target, offset / RATE, len(samples) / RATE))
        offset += len(samples)

    for block in iter_pcm(path):
        buf.append(block)
        buffered += len(block)
        while buffered >= size:
            joined = np.concatenate(buf)
            flush(joined[:size])
            buf, buffered = [joined[size:]], len(joined) - size
    if buffered:
        flush(np.concatenate(buf))
    if not pieces:
        raise AudioError("The audio is empty")
    return pieces


def duration_of(path: str) -> float:
    return sum(len(b) for b in iter_pcm(path)) / RATE


def merge_to_wav(items: list[tuple[str, float]], target: str) -> None:
    """Join chunk files into one WAV, padding gaps so timestamps stay aligned."""
    written = 0
    with wave.open(target, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        for path, offset in sorted(items, key=lambda x: x[1]):
            gap = int(offset * RATE) - written
            if gap > 0:
                w.writeframes(b"\0\0" * gap)
                written += gap
            for block in iter_pcm(path):
                w.writeframes(block.astype(np.int16).tobytes())
                written += len(block)
