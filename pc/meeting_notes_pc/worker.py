import multiprocessing
from collections.abc import Callable
from multiprocessing.connection import Connection
from pathlib import Path

from .jobs import Transcribe

HEARTBEAT_SECONDS = 0.5


class TranscriptionFailed(Exception):
    def __init__(self, code: str):
        super().__init__(code)
        self.code = code


def _work(sender: Connection, transcribe: Transcribe, path: Path, speaker_count: int | None) -> None:
    try:
        sender.send(("done", transcribe(path, speaker_count, lambda value: sender.send(("progress", value)))))
    except Exception as error:
        sender.send(("failed", type(error).__name__))


def run_in_process(transcribe: Transcribe, path: Path, speaker_count: int | None, on_progress: Callable[[float], None]) -> dict:
    context = multiprocessing.get_context("spawn")
    receiver, sender = context.Pipe(duplex=False)
    process = context.Process(target=_work, args=(sender, transcribe, path, speaker_count), daemon=True)
    process.start()
    sender.close()
    progress = 0.0
    try:
        while True:
            if receiver.poll(HEARTBEAT_SECONDS):
                try:
                    kind, value = receiver.recv()
                except EOFError:
                    raise TranscriptionFailed("WorkerCrashed") from None
                if kind == "done":
                    return value
                if kind == "failed":
                    raise TranscriptionFailed(value)
                progress = value
            on_progress(progress)
    finally:
        process.terminate()
        process.join()
        receiver.close()
