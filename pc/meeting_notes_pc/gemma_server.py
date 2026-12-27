import ctypes
import json
import os
import re
import secrets
import socket
import subprocess
import threading
import time
import urllib.error
import urllib.request
from collections.abc import Callable
from ctypes import wintypes
from pathlib import Path

from .notes import NotesCancelled, NotesFailed

CONTEXT_TOKENS = 8192
START_SECONDS = 240
REPLY_SECONDS = 900
CHECK_SECONDS = 0.3
SERVER_NAME = "llama-server.exe"
BACKENDS = ("nvidia-cuda12", "vulkan", "x86_64-avx2")
KILL_ON_JOB_CLOSE = 0x2000
EXTENDED_LIMITS = 9


class BasicLimits(ctypes.Structure):
    _fields_ = [
        ("processTime", ctypes.c_int64), ("jobTime", ctypes.c_int64), ("flags", wintypes.DWORD),
        ("minimumSet", ctypes.c_size_t), ("maximumSet", ctypes.c_size_t), ("processes", wintypes.DWORD),
        ("affinity", ctypes.c_size_t), ("priority", wintypes.DWORD), ("scheduling", wintypes.DWORD),
    ]


class ExtendedLimits(ctypes.Structure):
    _fields_ = [
        ("basic", BasicLimits), ("counters", ctypes.c_uint64 * 6), ("processMemory", ctypes.c_size_t),
        ("jobMemory", ctypes.c_size_t), ("peakProcess", ctypes.c_size_t), ("peakJob", ctypes.c_size_t),
    ]


def _end_with_this_app(process: subprocess.Popen) -> int:
    kernel = ctypes.WinDLL("kernel32", use_last_error=True)
    kernel.CreateJobObjectW.restype = wintypes.HANDLE
    kernel.SetInformationJobObject.argtypes = [wintypes.HANDLE, ctypes.c_int, ctypes.c_void_p, wintypes.DWORD]
    kernel.AssignProcessToJobObject.argtypes = [wintypes.HANDLE, wintypes.HANDLE]
    job = kernel.CreateJobObjectW(None, None)
    limits = ExtendedLimits()
    limits.basic.flags = KILL_ON_JOB_CLOSE
    is_ready = (
        job
        and kernel.SetInformationJobObject(job, EXTENDED_LIMITS, ctypes.byref(limits), ctypes.sizeof(limits))
        and kernel.AssignProcessToJobObject(job, int(process._handle))
    )
    if not is_ready:
        process.kill()
        raise ctypes.WinError(ctypes.get_last_error())
    return job


def _close_handle(handle: int) -> None:
    close = ctypes.windll.kernel32.CloseHandle
    close.argtypes = [wintypes.HANDLE]
    close(handle)


def _version(folder: Path) -> tuple[int, ...]:
    return tuple(int(part) for part in re.findall(r"\d+", folder.name.rpartition("-")[2]))


def _models_folder(root: Path) -> Path:
    try:
        chosen = json.loads((root / "settings.json").read_text("utf-8")).get("downloadsFolder")
    except (OSError, ValueError, AttributeError):
        chosen = None
    return Path(chosen) if isinstance(chosen, str) and chosen else root / "models"


def find_gemma(root: Path | None = None) -> tuple[Path, Path] | None:
    root = root or Path.home() / ".lmstudio"
    backends = root / "extensions" / "backends"
    servers = [
        folder / SERVER_NAME
        for kind in BACKENDS
        for folder in sorted(backends.glob(f"llama.cpp-*{kind}*"), key=_version, reverse=True)
        if (folder / SERVER_NAME).exists()
    ]
    models = sorted(
        file for file in _models_folder(root).glob("*/*/*.gguf")
        if re.match(r"gemma-4-e4b-it.*q4", file.name, re.IGNORECASE)
    )
    return (servers[0], models[0]) if servers and models else None


def _is_model_already_open() -> bool:
    listed = subprocess.run(
        ["tasklist", "/FI", f"IMAGENAME eq {SERVER_NAME}", "/FO", "CSV", "/NH"],
        capture_output=True, text=True, errors="replace", creationflags=subprocess.CREATE_NO_WINDOW,
    )
    return SERVER_NAME in listed.stdout


def _free_port() -> int:
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", 0))
        return probe.getsockname()[1]


class GemmaServer:
    def __init__(self, is_cancelled: Callable[[], bool]):
        self._is_cancelled = is_cancelled
        self._key = secrets.token_urlsafe(24)
        self._process: subprocess.Popen | None = None
        self._job: int | None = None

    def __enter__(self) -> "GemmaServer":
        files = find_gemma()
        if files is None:
            raise NotesFailed("NO_GEMMA")
        if _is_model_already_open():
            raise NotesFailed("GEMMA_IN_USE")
        server, model = files
        libraries = sorted(str(folder) for folder in server.parent.parent.glob("vendor/win-llama-*"))
        environment = {
            **{name: value for name, value in os.environ.items() if not name.startswith("LLAMA_")},
            "PATH": os.pathsep.join([str(server.parent), *libraries, os.environ["PATH"]]),
            "LLAMA_API_KEY": self._key,
        }
        port = _free_port()
        self._url = f"http://127.0.0.1:{port}"
        self._process = subprocess.Popen(
            [
                str(server), "--model", str(model), "--host", "127.0.0.1", "--port", str(port), "--no-webui", "--jinja",
                "--ctx-size", str(CONTEXT_TOKENS), "--parallel", "1", "--n-gpu-layers", "999", "--log-disable",
            ],
            env=environment, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            creationflags=subprocess.CREATE_NO_WINDOW | subprocess.BELOW_NORMAL_PRIORITY_CLASS,
        )
        try:
            self._job = _end_with_this_app(self._process)
            self._wait_until_ready()
        except BaseException:
            self.close()
            raise
        return self

    def __exit__(self, *_: object) -> None:
        self.close()

    def close(self) -> None:
        if self._process is not None:
            self._process.kill()
            self._process.wait()
        if self._job is not None:
            _close_handle(self._job)
            self._job = None

    def _request(self, path: str, body: dict | None, timeout: float) -> dict:
        request = urllib.request.Request(
            self._url + path,
            None if body is None else json.dumps(body).encode(),
            {"Content-Type": "application/json", "Authorization": f"Bearer {self._key}"},
        )
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        with opener.open(request, timeout=timeout) as response:
            return json.load(response)

    def _wait_until_ready(self) -> None:
        limit = time.monotonic() + START_SECONDS
        while time.monotonic() < limit:
            if self._is_cancelled():
                raise NotesCancelled
            if self._process.poll() is not None:
                break
            try:
                self._request("/health", None, 2)
                return
            except (OSError, ValueError):
                time.sleep(CHECK_SECONDS)
        raise NotesFailed("GEMMA_FAILED")

    def ask(self, system: str, prompt: str, schema: dict, max_tokens: int) -> dict:
        for can_think in (True, False):
            choice = self._complete(system, prompt, schema, max_tokens, can_think)
            try:
                if choice["finish_reason"] == "stop":
                    return json.loads(choice["message"]["content"])
            except (KeyError, TypeError, ValueError):
                continue
        raise NotesFailed("FAILED")

    def _complete(self, system: str, prompt: str, schema: dict, max_tokens: int, can_think: bool) -> dict:
        body = {
            "messages": [{"role": "system", "content": system}, {"role": "user", "content": prompt}],
            "temperature": 0,
            "max_tokens": max_tokens,
            "chat_template_kwargs": {"enable_thinking": can_think},
            "response_format": {"type": "json_schema", "json_schema": {"name": "reply", "strict": True, "schema": schema}},
        }
        outcome: list[dict | Exception] = []

        def run() -> None:
            try:
                outcome.append(self._request("/v1/chat/completions", body, REPLY_SECONDS))
            except Exception as error:
                outcome.append(error)

        worker = threading.Thread(target=run, daemon=True)
        worker.start()
        while worker.is_alive():
            worker.join(CHECK_SECONDS)
            if self._is_cancelled():
                self.close()
                raise NotesCancelled
        reply = outcome[0]
        if isinstance(reply, Exception):
            raise NotesFailed("GEMMA_FAILED") from None
        try:
            return reply["choices"][0]
        except (KeyError, IndexError, TypeError):
            raise NotesFailed("FAILED") from None
