import secrets
from pathlib import Path

from app.core.config import settings


def user_storage_root(user_id: str) -> Path:
    root = Path(settings.storage_root)
    path = root / user_id
    path.mkdir(parents=True, exist_ok=True)
    return path


def make_storage_path(user_id: str, filename: str) -> Path:
    safe_name = filename.replace("..", "").replace("/", "_").replace("\\", "_")
    token = secrets.token_hex(16)
    return user_storage_root(user_id) / f"{token}_{safe_name}"


def ensure_storage_root() -> None:
    Path(settings.storage_root).mkdir(parents=True, exist_ok=True)
