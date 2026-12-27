import queue
import threading
import time
from collections.abc import Callable

from .jobs import JOB_ID, RETENTION_SECONDS
from .notes import NotesCancelled, NotesFailed

MAX_WAITING = 20

WriteNotes = Callable[[str, dict, Callable[[], bool], Callable[[float], None]], dict]


class NoApiKey(Exception):
    pass


class TooManyNotes(Exception):
    pass


class EngineChanged(Exception):
    pass


class NotesJobs:
    def __init__(self, ready_engine: Callable[[], str | None], write_notes: WriteNotes):
        self._ready_engine = ready_engine
        self._write_notes = write_notes
        self._queue: queue.Queue[tuple[str, dict]] = queue.Queue()
        self._lock = threading.Lock()
        self._jobs: dict[str, dict] = {}

    def submit(self, job_id: str, request: dict) -> dict:
        if not JOB_ID.fullmatch(job_id):
            raise ValueError("Invalid job id")
        engine = self._ready_engine()
        if engine is None:
            raise NoApiKey
        if request.get("engine") not in (None, engine):
            raise EngineChanged
        with self._lock:
            self._purge()
            current = self._jobs.get(job_id)
            if current is not None and current["reply"]["status"] != "failed":
                return current["reply"]
            if self._active() >= MAX_WAITING:
                raise TooManyNotes
            job = {"reply": {"status": "writing"}, "createdAt": time.time(), "request": request, "engine": engine}
            self._jobs[job_id] = job
            self._queue.put((job_id, job))
            return job["reply"]

    def read(self, job_id: str) -> dict | None:
        with self._lock:
            job = self._jobs.get(job_id)
            return job and job["reply"]

    def delete(self, job_id: str) -> None:
        with self._lock:
            self._jobs.pop(job_id, None)

    def active_count(self) -> int:
        with self._lock:
            return self._active()

    def _active(self) -> int:
        return sum(job["reply"]["status"] == "writing" for job in self._jobs.values())

    def _purge(self) -> None:
        limit = time.time() - RETENTION_SECONDS
        self._jobs = {job_id: job for job_id, job in self._jobs.items() if job["createdAt"] > limit}

    def run_next(self, timeout: float | None = None) -> bool:
        try:
            job_id, job = self._queue.get(timeout=timeout)
        except queue.Empty:
            return False

        def is_cancelled() -> bool:
            return self._jobs.get(job_id) is not job

        if is_cancelled():
            return True

        def report(value: float) -> None:
            job["reply"] = {"status": "writing", "progress": round(value, 3)}

        try:
            reply = {"status": "done", "notes": self._write_notes(job["engine"], job["request"], is_cancelled, report)}
        except NotesCancelled:
            return True
        except NotesFailed as error:
            reply = {"status": "failed", "error": error.code}
        except Exception:
            reply = {"status": "failed", "error": "FAILED"}
        with self._lock:
            job["request"] = None
            job["reply"] = reply
        return True

    def run_forever(self) -> None:
        while True:
            self.run_next(timeout=600)
            with self._lock:
                self._purge()
