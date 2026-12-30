import http.client
import json
import os
import socket
import ssl
import tempfile
import threading
import time
import unittest
from contextlib import closing
from pathlib import Path
from unittest import mock

from meeting_notes_pc import pairing as pairing_module
from meeting_notes_pc import server as server_module
from meeting_notes_pc import service as service_module
from meeting_notes_pc.api_key import ApiKeyStore
from meeting_notes_pc.jobs import RETENTION_SECONDS, JobStore
from meeting_notes_pc.notes import NotesFailed

RESULT = {"language": "en", "durationMs": 1, "segments": []}
NOTES = {"summary": "Done."}
NOTES_REQUEST = json.dumps({"startedAt": "2026-12-24T09:00:00+07:00", "segments": [{"speaker": 1, "startMs": 0, "text": "secret words"}]})


def free_port() -> int:
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", 0))
        return probe.getsockname()[1]


class ServiceTest(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        self.home = Path(self.temporary.name)
        self.port = free_port()
        self.release = threading.Event()
        self.should_fail = False
        for patcher in (
            mock.patch.dict(os.environ, {"MEETING_NOTES_HOME": str(self.home), "MEETING_NOTES_HOST": "127.0.0.1"}),
            mock.patch.object(service_module, "PORT", self.port),
        ):
            patcher.start()
            self.addCleanup(patcher.stop)
        self.service = service_module.Service(self.transcribe, self.write_notes, self.write_gemma)
        self.service.start()
        self.context = ssl.create_default_context(cafile=str(self.home / "data" / "ca.pem"))

    def tearDown(self):
        self.release.set()
        self.service.server.shutdown()
        self.service.server.server_close()
        self.temporary.cleanup()

    def transcribe(self, path, speaker_count, on_progress):
        self.speaker_count = speaker_count
        on_progress(0.25)
        self.release.wait(5)
        if self.should_fail:
            raise RuntimeError("private words")
        return RESULT

    def write_notes(self, key, request, is_cancelled):
        self.notes_call = (key, request)
        self.release.wait(5)
        if self.should_fail:
            raise NotesFailed("NO_CREDIT")
        return NOTES

    def write_gemma(self, request, is_cancelled, on_progress):
        on_progress(0.5)
        self.release.wait(5)
        return {"summary": "Gemma."}

    def request(self, method, path, body=None, token=None, headers=None):
        connection = http.client.HTTPSConnection("127.0.0.1", self.port, context=self.context, timeout=5)
        all_headers = {**(headers or {}), **({"Authorization": f"Bearer {token}"} if token else {})}
        connection.request(method, path, body, all_headers)
        response = connection.getresponse()
        payload = response.read()
        connection.close()
        return response.status, json.loads(payload) if payload else None

    def pair(self):
        self.service.pairing.open()
        return self.request("POST", "/v1/pair", json.dumps({"code": self.service.pairing.code}))[1]["token"]

    def wait_for(self, job, token, status):
        for _ in range(100):
            current = self.request("GET", f"/v1/jobs/{job}", token=token)[1]
            if current.get("status") == status:
                return current
            time.sleep(0.02)
        self.fail(f"Never became {status}: {current}")

    def test_full_flow_deletes_audio_and_result(self):
        token = self.pair()
        self.assertEqual(self.request("PUT", "/v1/jobs/meeting-0001", b"audio", token)[0], 202)
        self.wait_for("meeting-0001", token, "transcribing")
        self.release.set()
        self.wait_for("meeting-0001", token, "done")
        self.assertEqual(self.request("GET", "/v1/jobs/meeting-0001/result", token=token), (200, RESULT))
        self.assertFalse(list(self.home.rglob("audio")))
        self.assertEqual(self.request("DELETE", "/v1/jobs/meeting-0001", token=token)[0], 204)
        self.assertEqual(self.request("GET", "/v1/jobs/meeting-0001", token=token)[0], 404)
        self.assertFalse(list((self.home / "data" / "uploads").iterdir()))

    def wait_for_notes(self, token, status):
        for _ in range(100):
            current = self.request("GET", "/v1/notes/notes-0001", token=token)[1]
            if current.get("status") == status:
                return current
            time.sleep(0.02)
        self.fail(f"Never became {status}: {current}")

    def test_notes_need_a_key_then_run_and_leave_nothing(self):
        path = "/v1/notes/notes-0001"
        self.assertEqual(self.request("PUT", path, NOTES_REQUEST, "wrong")[0], 401)
        token = self.pair()
        self.service.engine.save("claude")
        self.assertEqual(self.request("PUT", path, NOTES_REQUEST, token), (409, {"error": "NO_KEY"}))
        self.service.api_key.save("sk-test-value")
        self.assertEqual(self.request("PUT", path, NOTES_REQUEST, token), (202, {"status": "writing"}))
        self.assertEqual(self.request("PUT", path, NOTES_REQUEST, token), (202, {"status": "writing"}))
        self.assertEqual(self.service.notes.active_count(), 1)
        self.release.set()
        self.assertEqual(self.wait_for_notes(token, "done")["notes"], NOTES)
        self.assertEqual(self.notes_call[0], "sk-test-value")
        stored = b"".join(file.read_bytes() for file in self.home.rglob("*") if file.is_file())
        self.assertNotIn(b"secret words", stored)
        self.assertNotIn(b"sk-test-value", stored)
        self.assertEqual(self.request("DELETE", path, token=token)[0], 204)
        self.assertEqual(self.request("GET", path, token=token)[0], 404)

    def test_gemma_needs_no_key_and_never_runs_for_someone_who_chose_claude(self):
        token = self.pair()
        path = "/v1/notes/notes-0001"
        self.assertEqual(self.request("GET", "/v1/session", token=token), (200, {"ok": True, "notesEngine": "gemma"}))
        asked = {engine: json.dumps({**json.loads(NOTES_REQUEST), "engine": engine}) for engine in ("gemma", "claude", "other")}
        self.assertEqual(self.request("PUT", path, asked["claude"], token), (412, {"error": "ENGINE_CHANGED"}))
        self.assertEqual(self.request("PUT", path, asked["other"], token), (400, {"error": "INVALID_BODY"}))
        self.assertEqual(self.request("PUT", path, asked["gemma"], token)[0], 202)
        for _ in range(100):
            reply = self.request("GET", path, token=token)[1]
            if reply.get("progress"):
                break
            time.sleep(0.02)
        self.assertEqual(reply, {"status": "writing", "progress": 0.5})
        self.release.set()
        self.assertEqual(self.wait_for_notes(token, "done")["notes"], {"summary": "Gemma."})
        self.assertFalse(hasattr(self, "notes_call"))
        self.assertNotIn(b"secret words", b"".join(file.read_bytes() for file in self.home.rglob("*") if file.is_file()))

    def test_failed_notes_can_be_retried_and_bad_bodies_are_refused(self):
        token = self.pair()
        self.service.engine.save("claude")
        self.service.api_key.save("sk-test-value")
        self.should_fail = True
        self.release.set()
        path = "/v1/notes/notes-0001"
        for body in (b"{", b"[]", b"{}", json.dumps({"segments": []}), json.dumps({"segments": [{"speaker": "1", "startMs": 0, "text": "x"}]}), json.dumps({"startedAt": "soon", "segments": [{"speaker": 1, "startMs": 0, "text": "x"}]}), b"[" * 200_000):
            self.assertEqual(self.request("PUT", path, body, token), (400, {"error": "INVALID_BODY"}))
        self.request("PUT", path, NOTES_REQUEST, token)
        self.assertEqual(self.wait_for_notes(token, "failed")["error"], "NO_CREDIT")
        self.should_fail = False
        self.request("PUT", path, NOTES_REQUEST, token)
        self.wait_for_notes(token, "done")

    def test_the_key_survives_a_restart_and_can_be_removed(self):
        self.service.api_key.save("sk-test-value")
        again = ApiKeyStore(self.home / "data")
        self.assertEqual(again.load(), "sk-test-value")
        again.clear()
        self.assertIsNone(self.service.api_key.load())
        (self.home / "data" / "claude-key").write_bytes(b"broken")
        self.assertIsNone(again.load())

    def test_rejects_strangers_and_bad_ids(self):
        self.assertEqual(self.request("GET", "/v1/hello")[1], {"service": "meeting-notes-pc"})
        for method, path in (("PUT", "/v1/jobs/meeting-0001"), ("GET", "/v1/jobs/meeting-0001"), ("GET", "/v1/session")):
            self.assertEqual(self.request(method, path, b"x", "wrong")[0], 401)
        token = self.pair()
        self.assertEqual(self.request("PUT", "/v1/jobs/..%2F..%2Fescape", b"x", token)[0], 400)
        self.assertEqual(self.request("PUT", "/v1/jobs/meeting-0001", b"", token)[0], 411)
        with mock.patch.object(server_module, "MAX_UPLOAD_BYTES", 3):
            self.assertEqual(self.request("PUT", "/v1/jobs/meeting-0001", b"long", token)[0], 413)

    def test_code_changes_after_use_and_after_five_wrong_tries(self):
        first = self.service.pairing.code
        self.pair()
        self.service.pairing.open()
        second = self.service.pairing.code
        self.assertNotEqual(first, second)
        wrong = "00000000" if second != "00000000" else "11111111"
        for _ in range(5):
            self.assertEqual(self.request("POST", "/v1/pair", json.dumps({"code": wrong}))[0], 403)
        third = self.service.pairing.code
        self.assertNotEqual(second, third)
        self.assertEqual(self.request("POST", "/v1/pair", json.dumps({"code": third}))[0], 429)
        with mock.patch.object(pairing_module.time, "monotonic", return_value=time.monotonic() + pairing_module.LOCK_SECONDS + 1):
            self.assertIsNotNone(self.service.pairing.pair(third))

    def test_pairing_is_open_only_for_a_short_time_after_the_button(self):
        pairing = self.service.pairing
        attempt = lambda: self.request("POST", "/v1/pair", json.dumps({"code": pairing.code}))[0]
        self.assertEqual(attempt(), 403)
        pairing.open()
        with mock.patch.object(pairing_module.time, "monotonic", return_value=time.monotonic() + pairing_module.OPEN_SECONDS + 1):
            self.assertIsNone(pairing.pair(pairing.code))
        self.assertEqual(attempt(), 200)
        self.assertEqual(attempt(), 403)
        self.assertEqual(pairing.device_count, 1)

    def test_passes_only_sensible_speaker_counts(self):
        token = self.pair()
        self.release.set()
        for index, (query, expected) in enumerate((("?speakers=3", 3), ("", None), ("?speakers=0", None), ("?speakers=99", None), ("?speakers=x", None), ("?speakers=" + "9" * 5000, None))):
            job = f"speakers-{index}"
            self.assertEqual(self.request("PUT", f"/v1/jobs/{job}{query}", b"x", token)[0], 202)
            self.wait_for(job, token, "done")
            self.assertEqual(self.speaker_count, expected)

    def test_refuses_public_addresses_and_hides_versions(self):
        for address, expected in (("192.168.1.9", True), ("10.0.0.9", True), ("8.8.8.8", False), ("100.64.0.1", False)):
            self.assertEqual(self.service.server.verify_request(None, (address, 1)), expected)
        with closing(http.client.HTTPSConnection("127.0.0.1", self.port, context=self.context, timeout=5)) as connection:
            connection.request("GET", "/v1/hello")
            self.assertNotIn("Python", connection.getresponse().headers["Server"])

    def test_too_many_connections_do_not_block_later_ones(self):
        idle = [socket.create_connection(("127.0.0.1", self.port)) for _ in range(server_module.MAX_CONNECTIONS + 5)]
        time.sleep(0.3)
        self.assertLessEqual(sum("process_request_thread" in thread.name for thread in threading.enumerate()), server_module.MAX_CONNECTIONS)
        for connection in idle:
            connection.close()
        time.sleep(0.3)
        self.assertEqual(self.request("GET", "/v1/hello")[0], 200)

    def test_failure_hides_content_and_allows_retry(self):
        token = self.pair()
        self.should_fail = True
        self.release.set()
        self.request("PUT", "/v1/jobs/meeting-0001", b"audio", token)
        self.assertEqual(self.wait_for("meeting-0001", token, "failed")["error"], "RuntimeError")
        self.should_fail = False
        self.assertEqual(self.request("PUT", "/v1/jobs/meeting-0001", b"audio", token)[0], 202)
        self.wait_for("meeting-0001", token, "done")

    def test_cancelled_job_stops_and_frees_the_queue(self):
        directory = self.home / "cancel"
        steps = []

        def transcribe(path, speaker_count, on_progress):
            for step in range(3):
                if path.parent.name == "cancelled-job" and step == 1:
                    store.delete("cancelled-job")
                on_progress(step / 3)
                steps.append(path.parent.name)
            return RESULT

        store = JobStore(directory, transcribe)
        for job in ("cancelled-job", "following-job"):
            upload = self.home / job
            upload.write_bytes(b"x")
            store.submit(job, upload)
        store.run_next(timeout=1)
        store.run_next(timeout=1)
        self.assertEqual(steps, ["cancelled-job"] + ["following-job"] * 3)
        self.assertIsNone(store.status("cancelled-job"))
        self.assertEqual(store.status("following-job")["status"], "done")

    def test_cut_upload_leaves_nothing(self):
        token = self.pair()
        raw = self.context.wrap_socket(socket.create_connection(("127.0.0.1", self.port)), server_hostname="127.0.0.1")
        raw.sendall(f"PUT /v1/jobs/meeting-0002 HTTP/1.1\r\nHost: x\r\nAuthorization: Bearer {token}\r\nContent-Length: 100\r\n\r\npart".encode())
        raw.close()
        time.sleep(0.4)
        self.assertEqual(self.request("GET", "/v1/jobs/meeting-0002", token=token)[0], 404)
        self.assertFalse(list((self.home / "data" / "uploads").iterdir()))

    def test_untrusted_client_cannot_connect(self):
        with self.assertRaises(ssl.SSLCertVerificationError):
            ssl.create_default_context().wrap_socket(socket.create_connection(("127.0.0.1", self.port)), server_hostname="127.0.0.1")

    def test_restart_resumes_waiting_audio_and_purges_old_jobs(self):
        directory = self.home / "again"
        (directory / "waiting-job").mkdir(parents=True)
        (directory / "waiting-job" / "audio").write_bytes(b"x")
        (directory / "expired-job").mkdir()
        old = time.time() - RETENTION_SECONDS - 10
        os.utime(directory / "expired-job", (old, old))
        store = JobStore(directory, lambda path, speaker_count, on_progress: RESULT)
        self.assertTrue(store.run_next(timeout=1))
        self.assertEqual(store.status("waiting-job")["status"], "done")
        self.assertFalse((directory / "expired-job").exists())
