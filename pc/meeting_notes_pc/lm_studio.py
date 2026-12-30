import json
import subprocess
import time
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from pathlib import Path

from .gemma_server import is_model_open
from .notes import NotesCancelled, NotesFailed

LMS = Path.home() / ".lmstudio" / "bin" / "lms.exe"
COMMAND_SECONDS = 180
IDLE_WAIT_SECONDS = 600
CLOSE_WAIT_SECONDS = 20
RETURN_WAIT_SECONDS = 60
CHECK_SECONDS = 1


def _lms(*arguments: str) -> str:
    return subprocess.run(
        [str(LMS), *arguments], capture_output=True, text=True, encoding="utf-8", errors="replace", check=True,
        stdin=subprocess.DEVNULL, timeout=COMMAND_SECONDS, creationflags=subprocess.CREATE_NO_WINDOW,
    ).stdout


def _open_models() -> list[dict]:
    return json.loads(_lms("ps", "--json"))


def _wait_for(is_ready: Callable[[], bool], seconds: float, is_cancelled: Callable[[], bool]) -> None:
    limit = time.monotonic() + seconds
    while not is_ready():
        if is_cancelled():
            raise NotesCancelled
        if time.monotonic() >= limit:
            raise NotesFailed("GEMMA_IN_USE")
        time.sleep(CHECK_SECONDS)


def _load(model: dict) -> None:
    arguments = ["load", model["modelKey"], "--identifier", model["identifier"], "--yes"]
    for option, value in (("--context-length", model.get("contextLength")), ("--parallel", model.get("parallel"))):
        if value:
            arguments += [option, str(value)]
    if model.get("ttlMs"):
        arguments += ["--ttl", str(model["ttlMs"] // 1000)]
    try:
        _lms(*arguments, "--gpu", "max")
    except subprocess.CalledProcessError:
        _lms(*arguments)


def _is_idle(models: list[dict]) -> bool:
    return all(model["status"] == "idle" and not model["queued"] for model in models)


def _give_back(models: list[dict]) -> None:
    for model in models:
        def opened_meanwhile() -> list[dict]:
            return [other for other in _open_models() if other["identifier"] == model["identifier"]]

        try:
            _wait_for(lambda: _is_idle(opened_meanwhile()), RETURN_WAIT_SECONDS, lambda: False)
            if opened_meanwhile():
                _lms("unload", model["identifier"])
            _load(model)
        except (OSError, ValueError, KeyError, NotesFailed, subprocess.SubprocessError):
            continue


@contextmanager
def lm_studio_paused(is_cancelled: Callable[[], bool]) -> Iterator[None]:
    if not is_model_open() or not LMS.exists():
        yield
        return
    borrowed: list[dict] = []

    def is_idle() -> bool:
        nonlocal borrowed
        borrowed = _open_models()
        return _is_idle(borrowed)

    try:
        _wait_for(is_idle, IDLE_WAIT_SECONDS, is_cancelled)
    except (OSError, ValueError, KeyError, subprocess.SubprocessError):
        raise NotesFailed("GEMMA_IN_USE") from None
    try:
        try:
            for model in borrowed:
                _lms("unload", model["identifier"])
        except (OSError, subprocess.SubprocessError):
            raise NotesFailed("GEMMA_IN_USE") from None
        _wait_for(lambda: not is_model_open(), CLOSE_WAIT_SECONDS, is_cancelled)
        yield
    finally:
        _give_back(borrowed)
