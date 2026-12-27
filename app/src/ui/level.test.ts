import assert from "node:assert/strict";
import test from "node:test";
import { arcPath, glowIntensity, levelRatio, pushLevel, segmentsOf } from "./level.ts";

test("maps decibels to a bounded ratio", () => {
  assert.deepEqual([null, -160, -60, -30, 0, 5].map(levelRatio), [0, 0, 0, 0.5, 1, 1]);
});

test("glows only above room noise and never past full", () => {
  assert.deepEqual([0, 0.15, 0.45, 0.75, 1].map((ratio) => Number(glowIntensity(ratio).toFixed(2))), [0, 0, 0.5, 1, 1]);
});

test("keeps only the newest levels", () => {
  assert.deepEqual(pushLevel([0.1, 0.2], -30, 2), [0.2, 0.5]);
});

test("draws digits with the right segment count", () => {
  assert.deepEqual([..."0123456789"].map((digit) => segmentsOf(digit).length), [6, 2, 5, 5, 4, 5, 6, 3, 7, 6]);
  assert.equal(segmentsOf(":"), "");
});

test("starts arcs at the top and marks long sweeps", () => {
  assert.equal(arcPath(50, 40, 0, 90), "M 50.00 10.00 A 40 40 0 0 1 90.00 50.00");
  assert.match(arcPath(50, 40, 0, 270), /A 40 40 0 1 1/);
});
