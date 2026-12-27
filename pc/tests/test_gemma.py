import json
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from meeting_notes_pc import gemma_server
from meeting_notes_pc.engine import EngineStore
from meeting_notes_pc.gemma import OVERVIEW_SCHEMA, PART_CHARACTERS, REVIEW_SCHEMA, SAME_TASK_SCHEMA, compose_notes, merge_tasks, split_long_lines, split_parts
from meeting_notes_pc.gemma_server import GemmaServer, find_gemma
from meeting_notes_pc.notes import NOTES_SCHEMA, NotesCancelled, NotesFailed, parse_request, transcript_line


def request(count, text="We talked about the plan for the week and the customers."):
    return parse_request({"startedAt": "2026-12-24T09:00:00+07:00", "segments": [{"speaker": 1, "startMs": index * 1000, "text": f"{text} {index}"} for index in range(count)]})


def task(text, owner=None, due=None, *sources):
    return {"text": text, "owner": owner, "due_text": due, "source_ids": list(sources)}


class SplitTest(unittest.TestCase):
    def test_every_line_is_in_a_part_and_no_part_is_too_long(self):
        for count, text in ((1, "a"), (300, "ok"), (400, "We talked about it. " * 5), (40, "word " * 230)):
            segments = split_long_lines(request(count, text))["segments"]
            parts = split_parts(segments)
            self.assertEqual({index for part in parts for index in part}, set(range(len(segments))))
            for part in parts:
                self.assertLessEqual(sum(len(transcript_line(index + 1, segments[index])) for index in part), PART_CHARACTERS)
            for before, after in zip(parts, parts[1:]):
                self.assertLess(before.start, after.start)
                self.assertLessEqual(after.start, before.stop)

    def test_long_speech_is_split_without_losing_words(self):
        source = request(1, "alpha beta gamma " * 900)
        segments = split_long_lines(source)["segments"]
        self.assertGreater(len(segments), 5)
        self.assertEqual(" ".join(segment["text"] for segment in segments), source["segments"][0]["text"])
        self.assertEqual({segment["startMs"] for segment in segments}, {0})


class MergeTest(unittest.TestCase):
    def test_latest_deadline_wins_and_nothing_else_is_lost(self):
        tasks = [task("Send quote", "Speaker 2", "Wednesday", "s1"), task("Book room", None, None, "s2"), task("Send the quote", None, "January 5th", "s9")]
        merged = merge_tasks(tasks, [["t1", "t3"]])
        self.assertEqual(merged, [task("Send the quote", "Speaker 2", "January 5th", "s1", "s9"), tasks[1]])

    def test_different_names_are_never_the_same_task(self):
        tasks = [task("Call Mister Tanaka back"), task("Call Mister Olsen back"), task("Call back Mister Olsen")]
        self.assertEqual(merge_tasks(tasks, [["t1", "t2"]]), tasks)
        self.assertEqual(merge_tasks(tasks, [["t1", "t2", "t3"]]), tasks)
        self.assertEqual(len(merge_tasks(tasks, [["t2", "t3"]])), 2)
        self.assertEqual(len(merge_tasks([task("Send the quote to Northwind"), task("Send the revised quote")], [["t1", "t2"]])), 1)
        self.assertEqual(len(merge_tasks([task("Gọi Ánh"), task("Gọi Đức")], [["t1", "t2"]])), 2)

    def test_ignores_nonsense_groups(self):
        tasks = [task("A"), task("B"), task("C")]
        for groups in ([], [[]], [["t1"]], [["t1", "t1"]], [["t9", "t0", "x", "", "t", "t²"]]):
            self.assertEqual(merge_tasks(tasks, groups), tasks)
        self.assertEqual(len(merge_tasks(tasks, [["t1", "t2"], ["t2", "t3"]])), 2)


class ComposeTest(unittest.TestCase):
    def setUp(self):
        self.calls = []
        self.missing = []

    def ask(self, system, prompt, schema, max_tokens):
        self.calls.append((schema, system, prompt))
        if schema is SAME_TASK_SCHEMA:
            return {"groups": []}
        if schema is REVIEW_SCHEMA:
            return {"action_items": self.missing}
        overview = {"summary": f"Part {len(self.calls)}", "key_points": ["x"], "decisions": [], "open_questions": []}
        if schema is OVERVIEW_SCHEMA:
            return {**overview, "summary": "Whole meeting"}
        first = prompt.split("[s")[1].split("]")[0]
        return {**overview, "action_items": [
            {"text": f"Task {first}", "owner": "Nobody Known", "due_text": "the week", "due_date": "2027-01-01", "source_ids": [f"s{first}", "s99999"]},
            {"text": "No source", "owner": None, "due_text": None, "due_date": None, "source_ids": ["s99999"]},
        ]}

    def test_short_meeting_is_read_and_reviewed_once(self):
        progress = []
        notes = compose_notes(request(5), self.ask, progress.append)
        self.assertEqual((len(self.calls), progress, notes["summary"], len(notes["actionItems"])), (2, [0.0], "Part 1", 1))
        self.assertIn("Wednesday 2026-12-30", self.calls[0][1])
        self.assertEqual((notes["actionItems"][0]["owner"], notes["actionItems"][0]["dueDate"], notes["modelVersion"]), (None, None, "gemma-4-e4b"))

    def test_review_adds_what_was_missing_but_no_repeats(self):
        self.missing = [task("Task 1", None, None, "s2"), task("Do task 1", None, None, "s1"), task("Order the boxes", None, "tomorrow", "s1"), task("Unknown line", None, None, "s50")]
        notes = compose_notes(request(3, "Do it tomorrow."), self.ask, lambda value: None)
        self.assertEqual([(item["text"], item["dueDate"]) for item in notes["actionItems"]], [("Task 1", None), ("Order the boxes", "2026-12-25")])
        self.assertIn("- Task 1", self.calls[1][2])
        self.assertIn("</transcript>", self.calls[1][2])

    def test_long_meeting_keeps_tasks_from_every_part(self):
        progress = []
        source = request(900)
        notes = compose_notes(source, self.ask, progress.append)
        parts = sum(schema is NOTES_SCHEMA for schema, _, _ in self.calls)
        self.assertGreater(parts, 8)
        self.assertEqual(len(notes["actionItems"]), parts)
        self.assertEqual(notes["summary"], "Whole meeting")
        self.assertEqual(progress, sorted(progress))
        self.assertLess(progress[-1], 1)
        self.assertEqual(len({item["sourceMs"][0] for item in notes["actionItems"]}), parts)

    def test_unknown_date_gives_no_calendar(self):
        compose_notes({**request(2), "startedAt": None}, self.ask, lambda value: None)
        self.assertNotIn("Calendar", self.calls[0][1])


class FilesTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)

    def add(self, path):
        file = self.root / path
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_bytes(b"x")
        return file

    def test_picks_the_newest_graphics_card_server_and_the_right_model(self):
        self.assertIsNone(find_gemma(self.root))
        model = self.add("models/lmstudio-community/gemma-4-E4B-it-GGUF/gemma-4-E4B-it-Q4_K_M.gguf")
        self.add("models/lmstudio-community/gemma-4-E4B-it-GGUF/mmproj-gemma-4-E4B-it-BF16.gguf")
        self.add("models/x/y/Qwen-Q4_K_M.gguf")
        self.assertIsNone(find_gemma(self.root))
        backends = "extensions/backends/llama.cpp-win-x86_64-"
        cpu = self.add(f"{backends}avx2-9.0.0/llama-server.exe")
        self.assertEqual(find_gemma(self.root), (cpu, model))
        for version in ("2.9.0", "2.90.0", "2.100.1"):
            newest = self.add(f"{backends}nvidia-cuda12-avx2-{version}/llama-server.exe")
        self.assertEqual(find_gemma(self.root), (newest, model))

    def test_follows_a_moved_models_folder(self):
        self.add("extensions/backends/llama.cpp-win-x86_64-avx2-2.0.0/llama-server.exe")
        model = self.add("elsewhere/a/b/gemma-4-E4B-it-Q4_K_M.gguf")
        (self.root / "settings.json").write_text(json.dumps({"downloadsFolder": str(self.root / "elsewhere")}), "utf-8")
        self.assertEqual(find_gemma(self.root)[1], model)

    def test_engine_choice_is_kept_and_defaults_to_gemma(self):
        store = EngineStore(self.root)
        self.assertEqual(store.load(), "gemma")
        store.save("claude")
        self.assertEqual(EngineStore(self.root).load(), "claude")
        (self.root / "notes-engine").write_bytes(b"\xff\xfe")
        self.assertEqual(store.load(), "gemma")


class ServerTest(unittest.TestCase):
    def open(self, is_cancelled=lambda: False):
        with GemmaServer(is_cancelled):
            self.fail("Should not start")

    def code(self):
        with self.assertRaises(NotesFailed) as caught:
            self.open()
        return caught.exception.code

    def test_explains_why_it_cannot_start(self):
        with mock.patch.object(gemma_server, "find_gemma", return_value=None):
            self.assertEqual(self.code(), "NO_GEMMA")
        quits = Path(r"C:\Windows\System32\where.exe")
        with mock.patch.object(gemma_server, "find_gemma", return_value=(quits, Path("m.gguf"))):
            with mock.patch.object(gemma_server, "_is_model_already_open", return_value=True):
                self.assertEqual(self.code(), "GEMMA_IN_USE")
            with mock.patch.object(gemma_server, "_is_model_already_open", return_value=False):
                self.assertEqual(self.code(), "GEMMA_FAILED")

    def test_cancel_ends_the_process(self):
        started = []
        real = subprocess.Popen

        def start(command, **options):
            started.append(real(["ping", "-n", "60", "127.0.0.1"], **options))
            return started[-1]

        with (
            mock.patch.object(gemma_server, "find_gemma", return_value=(Path("s.exe"), Path("m.gguf"))),
            mock.patch.object(gemma_server, "_is_model_already_open", return_value=False),
            mock.patch.object(gemma_server.subprocess, "Popen", start),
            self.assertRaises(NotesCancelled),
        ):
            self.open(lambda: True)
        self.assertIsNotNone(started[0].poll())

    def test_a_cut_reply_is_asked_again_without_thinking(self):
        server = GemmaServer(lambda: False)
        replies = [{"finish_reason": "length", "message": {"content": "{"}}, {"finish_reason": "stop", "message": {"content": "{\"a\": 1}"}}]
        with mock.patch.object(server, "_complete", side_effect=replies) as complete:
            self.assertEqual(server.ask("", "", {}, 10), {"a": 1})
            self.assertEqual([call.args[-1] for call in complete.call_args_list], [True, False])
        with mock.patch.object(server, "_complete", return_value=replies[0]), self.assertRaises(NotesFailed) as caught:
            server.ask("", "", {}, 10)
        self.assertEqual(caught.exception.code, "FAILED")


if __name__ == "__main__":
    unittest.main()
