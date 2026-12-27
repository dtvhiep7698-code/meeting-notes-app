import os
from pathlib import Path


def home() -> Path:
    return Path(os.environ.get("MEETING_NOTES_HOME") or Path.home() / ".meeting-notes-pc")


def data_dir() -> Path:
    path = home() / "data"
    path.mkdir(parents=True, exist_ok=True)
    return path
