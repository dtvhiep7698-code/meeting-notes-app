import os
import ssl
import threading
import time
from collections.abc import Callable

from .api_key import ApiKeyStore
from .certificates import ensure_authority, issue_server_certificate, local_addresses
from .engine import CLAUDE, EngineStore
from .jobs import JobStore, Transcribe
from .notes import NotesFailed
from .notes_jobs import NotesJobs
from .pairing import Pairing
from .paths import data_dir
from .server import PORT, Server

ADDRESS_CHECK_SECONDS = 20


WriteClaudeNotes = Callable[[str, dict, Callable[[], bool]], dict]
WriteGemmaNotes = Callable[[dict, Callable[[], bool], Callable[[float], None]], dict]


class Service:
    def __init__(self, transcribe: Transcribe, write_claude: WriteClaudeNotes, write_gemma: WriteGemmaNotes):
        directory = data_dir()
        self._directory = directory
        ensure_authority(directory)
        self._addresses = local_addresses()
        self._context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        self._context.minimum_version = ssl.TLSVersion.TLSv1_2
        self._context.load_cert_chain(*issue_server_certificate(directory, self._addresses))
        self.pairing = Pairing(directory)
        self.jobs = JobStore(directory / "jobs", transcribe)
        self.api_key = ApiKeyStore(directory)
        self.engine = EngineStore(directory)
        self._write_claude = write_claude
        self._write_gemma = write_gemma
        self.notes = NotesJobs(self._ready_engine, self._write_notes)
        host = os.environ.get("MEETING_NOTES_HOST", "0.0.0.0")
        self.server = Server((host, PORT), self._context, self.pairing, self.jobs, self.notes, self.engine.load, directory / "uploads")

    def start(self) -> None:
        for target in (self.server.serve_forever, self.jobs.run_forever, self.notes.run_forever, self._follow_addresses):
            threading.Thread(target=target, daemon=True).start()

    def _ready_engine(self) -> str | None:
        engine = self.engine.load()
        return None if engine == CLAUDE and self.api_key.load() is None else engine

    def _write_notes(self, engine: str, request: dict, is_cancelled: Callable[[], bool], on_progress: Callable[[float], None]) -> dict:
        if engine != CLAUDE:
            return self._write_gemma(request, is_cancelled, on_progress)
        key = self.api_key.load()
        if key is None:
            raise NotesFailed("NO_KEY")
        return self._write_claude(key, request, is_cancelled)

    def _follow_addresses(self) -> None:
        while True:
            time.sleep(ADDRESS_CHECK_SECONDS)
            addresses = local_addresses()
            if addresses != self._addresses:
                self._context.load_cert_chain(*issue_server_certificate(self._directory, addresses))
                self._addresses = addresses
