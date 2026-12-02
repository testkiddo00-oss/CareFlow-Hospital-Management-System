import os
import json
import asyncio
from pathlib import Path

# Provider-independent storage adapter.
# Default: local filesystem under STORAGE_LOCAL_DIR (backend-managed, not publicly served).
# Optional production: S3-compatible object storage when STORAGE_PROVIDER=s3.

STORAGE_PROVIDER = (os.environ.get("STORAGE_PROVIDER") or "local").strip().lower()
STORAGE_LOCAL_DIR = os.environ.get("STORAGE_LOCAL_DIR") or str(Path(__file__).parent / "storage_data")
APP_NAME = "careflow"

_local_root = Path(STORAGE_LOCAL_DIR)


def _safe_rel(path: str) -> Path:
    # Prevent path traversal; normalize to a relative path under the storage root.
    p = Path(path)
    if p.is_absolute() or ".." in p.parts:
        raise ValueError("Invalid storage path")
    return p


def init_storage(force: bool = False):
    if STORAGE_PROVIDER == "local":
        _local_root.mkdir(parents=True, exist_ok=True)
        return "local"
    if STORAGE_PROVIDER == "s3":
        try:
            import boto3
        except ImportError:
            raise RuntimeError("boto3 is required for S3 storage")
        return "s3"
    raise RuntimeError(f"Unknown STORAGE_PROVIDER: {STORAGE_PROVIDER}")


def _put_local(path, data, ctype):
    rel = _safe_rel(path)
    target = _local_root / rel
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(data)
    (target.with_suffix(target.suffix + ".meta")).write_text(json.dumps({"content_type": ctype}), encoding="utf-8")
    return {"path": path}


def _get_local(path):
    rel = _safe_rel(path)
    target = _local_root / rel
    if not target.is_file():
        raise FileNotFoundError(path)
    data = target.read_bytes()
    ctype = "application/octet-stream"
    meta = target.with_suffix(target.suffix + ".meta")
    if meta.is_file():
        try:
            ctype = json.loads(meta.read_text(encoding="utf-8")).get("content_type", ctype)
        except Exception:
            pass
    return data, ctype


def _put_s3(path, data, ctype):
    import boto3
    bucket = os.environ["S3_BUCKET"]
    client = boto3.client(
        "s3",
        aws_access_key_id=os.environ.get("S3_ACCESS_KEY_ID"),
        aws_secret_access_key=os.environ.get("S3_SECRET_ACCESS_KEY"),
        region_name=os.environ.get("S3_REGION"),
        endpoint_url=os.environ.get("S3_ENDPOINT_URL"),
    )
    client.put_object(Bucket=bucket, Key=path, Body=data, ContentType=ctype)
    return {"path": path}


def _get_s3(path):
    import boto3
    bucket = os.environ["S3_BUCKET"]
    client = boto3.client(
        "s3",
        aws_access_key_id=os.environ.get("S3_ACCESS_KEY_ID"),
        aws_secret_access_key=os.environ.get("S3_SECRET_ACCESS_KEY"),
        region_name=os.environ.get("S3_REGION"),
        endpoint_url=os.environ.get("S3_ENDPOINT_URL"),
    )
    obj = client.get_object(Bucket=bucket, Key=path)
    return obj["Body"].read(), obj.get("ContentType", "application/octet-stream")


def _put(path, data, ctype):
    if STORAGE_PROVIDER == "s3":
        return _put_s3(path, data, ctype)
    return _put_local(path, data, ctype)


def _get(path):
    if STORAGE_PROVIDER == "s3":
        return _get_s3(path)
    return _get_local(path)


async def put_object(path, data, ctype):
    return await asyncio.to_thread(_put, path, data, ctype)


async def get_object(path):
    return await asyncio.to_thread(_get, path)