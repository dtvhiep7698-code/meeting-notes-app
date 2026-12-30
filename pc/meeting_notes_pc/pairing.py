import hashlib
import hmac
import json
import math
import secrets
import threading
import time
from pathlib import Path

MAX_ATTEMPTS = 5
LOCK_SECONDS = 60
OPEN_SECONDS = 120


class PairingLocked(Exception):
    pass


def _digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


class Pairing:
    def __init__(self, directory: Path):
        self._file = directory / "devices.json"
        self._lock = threading.Lock()
        self._digests: list[str] = json.loads(self._file.read_text("utf-8")) if self._file.exists() else []
        self._attempts = 0
        self._locked_until = 0.0
        self._open_until = 0.0
        self.code = self._new_code()

    @staticmethod
    def _new_code() -> str:
        return f"{secrets.randbelow(10**8):08d}"

    @property
    def device_count(self) -> int:
        return len(self._digests)

    @property
    def seconds_left(self) -> int:
        return max(0, math.ceil(self._open_until - time.monotonic()))

    def open(self) -> None:
        with self._lock:
            self.code = self._new_code()
            self._open_until = time.monotonic() + OPEN_SECONDS

    def pair(self, code: str) -> str | None:
        with self._lock:
            if not self.seconds_left:
                return None
            if time.monotonic() < self._locked_until:
                raise PairingLocked
            if not hmac.compare_digest(code.encode(), self.code.encode()):
                self._attempts += 1
                if self._attempts >= MAX_ATTEMPTS:
                    self._attempts = 0
                    self._locked_until = time.monotonic() + LOCK_SECONDS
                    self.code = self._new_code()
                return None
            token = secrets.token_urlsafe(32)
            self._save([*self._digests, _digest(token)])
            self._attempts = 0
            self._open_until = 0.0
            return token

    def is_allowed(self, token: str) -> bool:
        digest = _digest(token)
        with self._lock:
            return any([hmac.compare_digest(digest, known) for known in self._digests])

    def forget_all(self) -> None:
        with self._lock:
            self._save([])

    def _save(self, digests: list[str]) -> None:
        self._digests = digests
        self._file.write_text(json.dumps(digests), "utf-8")
