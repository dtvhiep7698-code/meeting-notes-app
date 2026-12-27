import ipaddress
import json
import ssl
import tempfile
import threading
from collections.abc import Callable
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit

from .certificates import PRIVATE_NETWORKS
from .jobs import JOB_ID, JobStore
from .notes import parse_request
from .notes_jobs import EngineChanged, NoApiKey, NotesJobs, TooManyNotes
from .pairing import Pairing, PairingLocked

PORT = 47865
MAX_UPLOAD_BYTES = 500_000_000
MAX_JSON_BYTES = 1000
MAX_NOTES_BYTES = 8_000_000
SOCKET_TIMEOUT_SECONDS = 30
MAX_CONNECTIONS = 32
MAX_SPEAKERS = 10


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version = "MeetingNotesPC"
    sys_version = ""
    timeout = SOCKET_TIMEOUT_SECONDS
    server: "Server"

    def setup(self) -> None:
        self.request.settimeout(SOCKET_TIMEOUT_SECONDS)
        self.request.do_handshake()
        super().setup()

    def log_message(self, format: str, *args: object) -> None:
        return

    def _send(self, status: int, body: dict | bytes | None = None) -> None:
        payload = b"" if body is None else body if isinstance(body, bytes) else json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        if status >= 400:
            self.close_connection = True
            self.send_header("Connection", "close")
        self.end_headers()
        self.wfile.write(payload)

    def _length(self) -> int:
        try:
            return int(self.headers.get("Content-Length", ""))
        except ValueError:
            return -1

    def _is_allowed(self) -> bool:
        scheme, _, token = self.headers.get("Authorization", "").partition(" ")
        return scheme == "Bearer" and self.server.pairing.is_allowed(token)

    def _route(self, method: str) -> None:
        parts = [unquote(part) for part in urlsplit(self.path).path.strip("/").split("/")]
        if method == "GET" and parts == ["v1", "hello"]:
            return self._send(200, {"service": "meeting-notes-pc"})
        if method == "POST" and parts == ["v1", "pair"]:
            return self._pair()
        if not self._is_allowed():
            return self._send(401, {"error": "UNAUTHORIZED"})
        if method == "GET" and parts == ["v1", "session"]:
            return self._send(200, {"ok": True, "notesEngine": self.server.notes_engine()})
        if len(parts) == 3 and parts[:2] == ["v1", "notes"]:
            return self._notes(method, parts[2])
        if len(parts) not in (3, 4) or parts[:2] != ["v1", "jobs"]:
            return self._send(404, {"error": "NOT_FOUND"})
        jobs, job_id = self.server.jobs, parts[2]
        try:
            jobs.folder(job_id)
        except ValueError:
            return self._send(400, {"error": "INVALID_JOB_ID"})
        if len(parts) == 4:
            result = jobs.result(job_id) if method == "GET" and parts[3] == "result" else None
            return self._send(404, {"error": "NOT_FOUND"}) if result is None else self._send(200, result)
        if method == "GET":
            status = jobs.status(job_id)
            return self._send(404, {"error": "NOT_FOUND"}) if status is None else self._send(200, status)
        if method == "PUT":
            return self._upload(job_id)
        if method == "DELETE":
            jobs.delete(job_id)
            return self._send(204)
        self._send(405, {"error": "METHOD_NOT_ALLOWED"})

    def _pair(self) -> None:
        length = self._length()
        if not 0 < length <= MAX_JSON_BYTES:
            return self._send(400, {"error": "INVALID_BODY"})
        try:
            code = json.loads(self.rfile.read(length))["code"]
        except (ValueError, KeyError, TypeError):
            return self._send(400, {"error": "INVALID_BODY"})
        try:
            token = self.server.pairing.pair(str(code))
        except PairingLocked:
            return self._send(429, {"error": "PAIRING_LOCKED"})
        self._send(403, {"error": "WRONG_CODE"}) if token is None else self._send(200, {"token": token})

    def _notes(self, method: str, job_id: str) -> None:
        notes = self.server.notes
        if not JOB_ID.fullmatch(job_id):
            return self._send(400, {"error": "INVALID_JOB_ID"})
        if method == "GET":
            reply = notes.read(job_id)
            return self._send(404, {"error": "NOT_FOUND"}) if reply is None else self._send(200, reply)
        if method == "DELETE":
            notes.delete(job_id)
            return self._send(204)
        if method != "PUT":
            return self._send(405, {"error": "METHOD_NOT_ALLOWED"})
        length = self._length()
        if length > MAX_NOTES_BYTES:
            return self._send(413, {"error": "TOO_LARGE"})
        if length <= 0:
            return self._send(411, {"error": "LENGTH_REQUIRED"})
        try:
            request = parse_request(json.loads(self.rfile.read(length)))
        except (ValueError, RecursionError):
            return self._send(400, {"error": "INVALID_BODY"})
        try:
            self._send(202, notes.submit(job_id, request))
        except NoApiKey:
            self._send(409, {"error": "NO_KEY"})
        except EngineChanged:
            self._send(412, {"error": "ENGINE_CHANGED"})
        except TooManyNotes:
            self._send(503, {"error": "BUSY"})

    def _speaker_count(self) -> int | None:
        value = parse_qs(urlsplit(self.path).query).get("speakers", [""])[0]
        return int(value) if value.isascii() and value.isdigit() and len(value) < 4 and 1 <= int(value) <= MAX_SPEAKERS else None

    def _upload(self, job_id: str) -> None:
        remaining = self._length()
        if remaining <= 0:
            return self._send(411, {"error": "LENGTH_REQUIRED"})
        if remaining > MAX_UPLOAD_BYTES:
            return self._send(413, {"error": "TOO_LARGE"})
        with tempfile.NamedTemporaryFile(dir=self.server.upload_dir, delete=False) as target:
            upload = Path(target.name)
            try:
                while remaining > 0:
                    chunk = self.rfile.read(min(remaining, 1 << 20))
                    if not chunk:
                        raise ConnectionError("Upload was cut short")
                    target.write(chunk)
                    remaining -= len(chunk)
            except OSError:
                target.close()
                upload.unlink(missing_ok=True)
                self.close_connection = True
                return
        self._send(202, self.server.jobs.submit(job_id, upload, self._speaker_count()))

    def do_GET(self) -> None:
        self._route("GET")

    def do_POST(self) -> None:
        self._route("POST")

    def do_PUT(self) -> None:
        self._route("PUT")

    def do_DELETE(self) -> None:
        self._route("DELETE")


class Server(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = False

    def __init__(self, address: tuple[str, int], context: ssl.SSLContext, pairing: Pairing, jobs: JobStore, notes: NotesJobs, notes_engine: Callable[[], str], upload_dir: Path):
        super().__init__(address, Handler)
        self.socket = context.wrap_socket(self.socket, server_side=True, do_handshake_on_connect=False)
        self.pairing = pairing
        self.jobs = jobs
        self.notes = notes
        self.notes_engine = notes_engine
        self.upload_dir = upload_dir
        self._slots = threading.BoundedSemaphore(MAX_CONNECTIONS)
        self._networks = [ipaddress.ip_network(network) for network in PRIVATE_NETWORKS]
        upload_dir.mkdir(parents=True, exist_ok=True)
        for leftover in upload_dir.iterdir():
            leftover.unlink(missing_ok=True)

    def verify_request(self, request: object, client_address: tuple[str, int]) -> bool:
        address = ipaddress.ip_address(client_address[0])
        return any(address in network for network in self._networks)

    def process_request(self, request: object, client_address: object) -> None:
        if not self._slots.acquire(blocking=False):
            return self.shutdown_request(request)
        super().process_request(request, client_address)

    def process_request_thread(self, request: object, client_address: object) -> None:
        try:
            super().process_request_thread(request, client_address)
        finally:
            self._slots.release()

    def handle_error(self, request: object, client_address: object) -> None:
        return
