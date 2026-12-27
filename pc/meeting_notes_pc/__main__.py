import ctypes
import sys
import threading
from collections.abc import Callable
from contextlib import contextmanager
from pathlib import Path

from .gemma import write_gemma_notes
from .notes import NotesCancelled, write_notes
from .power import keep_awake
from .service import Service
from .transcriber import transcribe
from .window import Window, system_language
from .worker import run_in_process


graphics_card = threading.Lock()


@contextmanager
def alone_on_graphics_card(while_waiting: Callable[[], None]):
    while not graphics_card.acquire(timeout=0.5):
        while_waiting()
    try:
        yield
    finally:
        graphics_card.release()


def transcribe_awake(path: Path, speaker_count: int | None, on_progress: Callable[[float], None]) -> dict:
    with keep_awake(), alone_on_graphics_card(lambda: on_progress(0.0)):
        return run_in_process(transcribe, path, speaker_count, on_progress)


def write_gemma_notes_awake(request: dict, is_cancelled: Callable[[], bool], on_progress: Callable[[float], None]) -> dict:
    def stop_if_cancelled() -> None:
        if is_cancelled():
            raise NotesCancelled

    with keep_awake(), alone_on_graphics_card(stop_if_cancelled):
        return write_gemma_notes(request, is_cancelled, on_progress)


def write_notes_awake(key: str, request: dict, is_cancelled: Callable[[], bool]) -> dict:
    with keep_awake():
        return write_notes(key, request, is_cancelled)


def main() -> None:
    ctypes.windll.shcore.SetProcessDpiAwareness(1)
    try:
        service = Service(transcribe_awake, write_notes_awake, write_gemma_notes_awake)
    except OSError:
        ctypes.windll.user32.MessageBoxW(None, "Meeting Notes PC is already running, or port 47865 is in use.", "Meeting Notes PC", 0x10)
        sys.exit(1)
    service.start()
    Window(service, system_language()).root.mainloop()


if __name__ == "__main__":
    main()
