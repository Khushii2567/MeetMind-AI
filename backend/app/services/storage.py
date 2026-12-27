"""Audio storage on local disk or any S3-compatible bucket."""
import shutil
import tempfile
from contextlib import contextmanager
from pathlib import Path

from app.config import get_settings


def _s3():
    import boto3

    return boto3.client("s3", endpoint_url=get_settings().s3_endpoint_url or None)


def _local(key: str) -> Path:
    root = Path(get_settings().storage_path).resolve()
    target = (root / key).resolve()
    if not target.is_relative_to(root):
        raise ValueError("Invalid storage key")
    return target


def save(key: str, source: Path) -> None:
    s = get_settings()
    if s.storage_backend == "s3":
        _s3().upload_file(str(source), s.s3_bucket, key)
    else:
        target = _local(key)
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, target)


@contextmanager
def open_path(key: str):
    """Give a local file path for a stored object."""
    s = get_settings()
    if s.storage_backend != "s3":
        yield str(_local(key))
        return
    with tempfile.TemporaryDirectory() as tmp:
        target = Path(tmp) / Path(key).name
        _s3().download_file(s.s3_bucket, key, str(target))
        yield str(target)


def delete(key: str) -> None:
    s = get_settings()
    if s.storage_backend == "s3":
        _s3().delete_object(Bucket=s.s3_bucket, Key=key)
    else:
        _local(key).unlink(missing_ok=True)
