import assert from "node:assert/strict";
import { test } from "node:test";
import { dictionaries } from "./i18n/strings.ts";
import { type PlaybackSnapshot, describeStall, interpretPlayback, positionAt } from "./playback.ts";

const base: PlaybackSnapshot = {
  playing: false,
  isLoaded: false,
  playbackState: "buffering",
  currentTime: 0,
  didJustFinish: false,
  error: null,
};

test("error wins over every other state", () => {
  const outcome = interpretPlayback({ ...base, playing: true, isLoaded: true, error: "Source error" });
  assert.deepEqual(outcome, { kind: "failed", message: "Source error" });
});

test("reports position in milliseconds while playing", () => {
  const outcome = interpretPlayback({ ...base, playing: true, isLoaded: true, currentTime: 1.5 });
  assert.deepEqual(outcome, { kind: "playing", positionMs: 1500 });
});

test("buffering is loading, not playing", () => {
  assert.deepEqual(interpretPlayback({ ...base, playing: true }), { kind: "loading" });
});

test("reports the end of the file", () => {
  assert.deepEqual(interpretPlayback({ ...base, isLoaded: true, didJustFinish: true }), { kind: "finished" });
});

test("stall messages separate blocked playback from unreadable files", () => {
  assert.match(describeStall({ ...base, isLoaded: true, playbackState: "ready" }, dictionaries.vi.player), /không cho phát/);
  assert.match(describeStall({ ...base, isLoaded: true, playing: true }, dictionaries.vi.player), /vị trí không tăng/);
  assert.match(describeStall({ ...base, playbackState: "idle" }, dictionaries.en.player), /idle/);
});

test("maps a drag to a position and clamps outside the bar", () => {
  assert.equal(positionAt(50, 200, 60_000), 15_000);
  assert.equal(positionAt(-20, 200, 60_000), 0);
  assert.equal(positionAt(999, 200, 60_000), 60_000);
  assert.equal(positionAt(10, 0, 60_000), 0);
});
