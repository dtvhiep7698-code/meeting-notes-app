import json
import queue
import re
import shutil
import threading
import time
from collections.abc import Callable
from pathlib import Path

RETENTION_SECONDS = 48 * 3600
JOB_ID = re.compile(r"[A-Za-z0-9-]{8,64}")

Transcribe = Callable[[Path, int | None, Callable[[float], None]], dict]


class JobCancelled(Exception):
    pass


class JobStore:
    def __init__(self, directory: Path, transcribe: Transcribe):
        self._directory = directory
        self._directory.mkdir(parents=True, exist_ok=True)
        self._transcribe = transcribe
        self._queue: queue.Queue[str] = queue.Queue()
        self._lock = threading.Lock()
        self._progress: dict[str, float] = {}
        self.purge_expired()
        for folder in sorted(self._directory.iterdir()):
            if (folder / "audio").exists() and not (folder / "error").exists():
                self._queue.put(folder.name)

    def folder(self, job_id: str) -> Path:
        if not JOB_ID.fullmatch(job_id):
            raise ValueError("Invalid job id")
        return self._directory / job_id

    def status(self, job_id: str) -> dict | None:
        folder = self.folder(job_id)
        if (folder / "result.json").exists():
            return {"status": "done", "progress": 1}
        if (folder / "error").exists():
            return {"status": "failed", "error": (folder / "error").read_text("utf-8")}
        if (folder / "audio").exists():
            progress = self._progress.get(job_id)
            return {"status": "queued", "progress": 0} if progress is None else {"status": "transcribing", "progress": round(progress, 3)}
        return None

    def result(self, job_id: str) -> bytes | None:
        file = self.folder(job_id) / "result.json"
        return file.read_bytes() if file.exists() else None

    def submit(self, job_id: str, upload: Path, speaker_count: int | None = None) -> dict:
        folder = self.folder(job_id)
        with self._lock:
            current = self.status(job_id)
            if current is not None and current["status"] != "failed":
                upload.unlink(missing_ok=True)
                return current
            folder.mkdir(exist_ok=True)
            (folder / "error").unlink(missing_ok=True)
            (folder / "speakers").write_text(str(speaker_count or 0), "utf-8")
            upload.replace(folder / "audio")
            self._queue.put(job_id)
        return {"status": "queued", "progress": 0}

    def delete(self, job_id: str) -> None:
        with self._lock:
            shutil.rmtree(self.folder(job_id), ignore_errors=True)

    def purge_expired(self) -> None:
        for folder in self._directory.iterdir():
            if time.time() - folder.stat().st_mtime > RETENTION_SECONDS:
                if folder.is_dir():
                    shutil.rmtree(folder, ignore_errors=True)
                else:
                    folder.unlink(missing_ok=True)

    def active_count(self) -> int:
        return sum(1 for folder in self._directory.iterdir() if (folder / "audio").exists() and not (folder / "error").exists())

    def run_next(self, timeout: float | None = None) -> bool:
        try:
            job_id = self._queue.get(timeout=timeout)
        except queue.Empty:
            return False
        folder = self.folder(job_id)
        audio = folder / "audio"
        if not audio.exists():
            return True
        self._progress[job_id] = 0.0

        def report(value: float) -> None:
            if not audio.exists():
                raise JobCancelled
            self._progress[job_id] = value

        try:
            speakers = folder / "speakers"
            count = int(speakers.read_text("utf-8")) if speakers.exists() else 0
            result = self._transcribe(audio, count or None, report)
            with self._lock:
                if folder.exists():
                    partial = folder / "result.part"
                    partial.write_text(json.dumps(result, ensure_ascii=False), "utf-8")
                    partial.replace(folder / "result.json")
                    audio.unlink(missing_ok=True)
        except Exception as error:
            with self._lock:
                if folder.exists():
                    (folder / "error").write_text(getattr(error, "code", type(error).__name__), "utf-8")
        finally:
            self._progress.pop(job_id, None)
        return True

    def run_forever(self) -> None:
        while True:
            self.run_next(timeout=600)
            self.purge_expired()
