import os
import time
import unittest
from pathlib import Path

from meeting_notes_pc.worker import TranscriptionFailed, run_in_process


def succeed(path, speaker_count, on_progress):
    on_progress(0.5)
    return {"name": path.name}


def fail(path, speaker_count, on_progress):
    raise ValueError("private words")


def crash(path, speaker_count, on_progress):
    os._exit(3)


def hang(path, speaker_count, on_progress):
    time.sleep(60)


class Stop(Exception):
    pass


class WorkerTest(unittest.TestCase):
    def test_returns_result_and_progress(self):
        seen = []
        self.assertEqual(run_in_process(succeed, Path("a"), None, seen.append), {"name": "a"})
        self.assertIn(0.5, seen)

    def test_reports_only_the_kind_of_failure(self):
        for work, code in ((fail, "ValueError"), (crash, "WorkerCrashed")):
            with self.assertRaises(TranscriptionFailed) as caught:
                run_in_process(work, Path("a"), None, lambda value: None)
            self.assertEqual(str(caught.exception), code)

    def test_cancel_stops_a_busy_worker(self):
        def stop(value):
            raise Stop

        started = time.monotonic()
        with self.assertRaises(Stop):
            run_in_process(hang, Path("a"), None, stop)
        self.assertLess(time.monotonic() - started, 5)
