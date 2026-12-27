import assert from "node:assert/strict";
import test from "node:test";
import { formatDuration, formatRecordingTitle } from "./format.ts";
import { type LogEvent, parseLog, summarizeLog } from "./recordingLog.ts";

const level = (atMs: number, db: number): LogEvent => ({ type: "level", atMs, db, fileSize: 0 });

test("ignores a line cut by a crash", () => {
  assert.equal(parseLog('{"type":"started","atMs":1}\n{"type":"level","atM').length, 1);
});

test("uses the last event when the app was killed", () => {
  const summary = summarizeLog([{ type: "started", atMs: 0 }, level(1000, -20), level(9000, -20)]);
  assert.equal(summary.observedMs, 9000);
  assert.equal(summary.stopReason, null);
  assert.equal(summary.longestSampleGapMs, 8000);
});

test("counts silence only between close silent samples", () => {
  const events = [level(0, -160), level(1000, -160), level(2000, -30), level(3000, -160), level(60_000, -160)];
  assert.equal(summarizeLog(events).silentMs, 1000);
});

test("keeps stop reason and errors", () => {
  const summary = summarizeLog([
    { type: "started", atMs: 0 },
    { type: "error", atMs: 4, message: "x" },
    { type: "stopped", atMs: 5, reason: "system" },
  ]);
  assert.deepEqual([summary.observedMs, summary.stopReason, summary.errors], [5, "system", ["x"]]);
});

test("handles an empty log", () => {
  assert.equal(summarizeLog([]).observedMs, null);
});

test("formats long durations", () => {
  assert.equal(formatDuration(7_265_900), "02:01:05");
});

test("reports the loudest sample", () => {
  assert.equal(summarizeLog([level(0, -160), level(1000, -18), level(2000, -40)]).loudestDb, -18);
  assert.equal(summarizeLog([]).loudestDb, null);
});

test("shows the recording name as local time", () => {
  const date = new Date(2026, 11, 26, 16, 5, 9, 7);
  const name = `${date.toISOString().replace(/[:.]/g, "-")}.aac`;
  assert.equal(formatRecordingTitle(name), "26/12/2026 16:05:09");
  assert.equal(formatRecordingTitle("other.aac"), "other.aac");
});
