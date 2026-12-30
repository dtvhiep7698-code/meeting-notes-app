import json
import subprocess
import unittest
from pathlib import Path
from unittest import mock

from meeting_notes_pc import lm_studio
from meeting_notes_pc.lm_studio import lm_studio_paused
from meeting_notes_pc.notes import NotesCancelled, NotesFailed

GEMMA = {"modelKey": "google/gemma-4-e4b", "identifier": "jarvis", "status": "idle", "queued": 0, "contextLength": 8192, "parallel": 4, "ttlMs": None}


class PauseTest(unittest.TestCase):
    def setUp(self):
        self.open = {"jarvis": GEMMA}
        self.commands = []
        self.statuses = []
        self.broken = set()
        for name, value in {"_lms": self.lms, "is_model_open": lambda: bool(self.open), "LMS": Path(__file__), "CHECK_SECONDS": 0}.items():
            patch = mock.patch.object(lm_studio, name, value)
            patch.start()
            self.addCleanup(patch.stop)

    def lms(self, *arguments):
        command = arguments[0]
        if command in self.broken:
            raise subprocess.CalledProcessError(1, "lms")
        if command == "ps":
            status = self.statuses.pop(0) if self.statuses else "idle"
            return json.dumps([{**model, "status": status} for model in self.open.values()])
        self.commands.append(arguments)
        if command == "unload":
            del self.open[arguments[1]]
        else:
            self.open[arguments[arguments.index("--identifier") + 1]] = GEMMA
        return ""

    def test_model_is_free_inside_and_returned_with_its_settings(self):
        with lm_studio_paused(lambda: False):
            self.assertEqual(self.open, {})
        self.assertEqual(self.commands, [
            ("unload", "jarvis"),
            ("load", "google/gemma-4-e4b", "--identifier", "jarvis", "--yes", "--context-length", "8192", "--parallel", "4", "--gpu", "max"),
        ])

    def test_model_is_returned_after_an_error_or_cancel(self):
        for error in (NotesFailed("FAILED"), NotesCancelled(), RuntimeError()):
            with self.assertRaises(type(error)), lm_studio_paused(lambda: False):
                raise error
            self.assertIn("jarvis", self.open)

    def test_waits_until_an_answer_is_finished(self):
        self.statuses = ["generating", "processingPrompt", "idle"]
        with lm_studio_paused(lambda: False):
            self.assertEqual(self.statuses, [])
        self.assertEqual(len(self.commands), 2)

    def test_never_interrupts_a_busy_model(self):
        self.statuses = ["generating"] * 1000
        with mock.patch.object(lm_studio, "IDLE_WAIT_SECONDS", 0), self.assertRaises(NotesFailed) as caught, lm_studio_paused(lambda: False):
            pass
        self.assertEqual((caught.exception.code, self.commands), ("GEMMA_IN_USE", []))
        with self.assertRaises(NotesCancelled), lm_studio_paused(lambda: True):
            pass
        self.assertEqual(self.commands, [])

    def test_replaces_a_copy_that_was_opened_meanwhile(self):
        with lm_studio_paused(lambda: False):
            self.open["jarvis"] = {**GEMMA, "ttlMs": 3600000}
        self.assertEqual([command[0] for command in self.commands], ["unload", "unload", "load"])

    def test_leaves_a_copy_that_is_answering(self):
        with mock.patch.object(lm_studio, "RETURN_WAIT_SECONDS", 0), lm_studio_paused(lambda: False):
            self.open["jarvis"] = GEMMA
            self.statuses = ["generating"] * 1000
        self.assertEqual(len(self.commands), 1)

    def test_problems_with_lm_studio(self):
        self.broken = {"unload"}
        with self.assertRaises(NotesFailed) as caught, lm_studio_paused(lambda: False):
            pass
        self.assertEqual(caught.exception.code, "GEMMA_IN_USE")
        self.broken = {"load"}
        with lm_studio_paused(lambda: False):
            pass

    def test_loads_with_automatic_placement_when_the_card_is_too_full(self):
        real = lm_studio._lms

        def refuse_max(*arguments):
            if "--gpu" in arguments:
                raise subprocess.CalledProcessError(1, "lms")
            return real(*arguments)

        with mock.patch.object(lm_studio, "_lms", refuse_max), lm_studio_paused(lambda: False):
            pass
        self.assertIn("jarvis", self.open)

    def test_does_not_touch_lm_studio_when_nothing_is_open(self):
        self.open = {}
        with lm_studio_paused(lambda: False):
            pass
        self.assertEqual(self.commands, [])


if __name__ == "__main__":
    unittest.main()
