import assert from "node:assert/strict";
import test from "node:test";
import { inspectAdts } from "./adts.ts";
import { concat, sourceOf } from "./testSource.ts";

function frame(length: number, rateIndex = 8): Uint8Array {
  const bytes = new Uint8Array(length).fill(0x11);
  bytes.set([0xff, 0xf1, 0x40 | (rateIndex << 2), 0x40 | (length >> 11), (length >> 3) & 0xff, ((length & 7) << 5) | 0x1f, 0xfc]);
  return bytes;
}

const frames = (count: number, length = 384) => concat(...Array.from({ length: count }, () => frame(length)));

test("measures duration of 16 kHz frames", () => {
  assert.deepEqual(inspectAdts(sourceOf(frames(1000))), {
    durationMs: 64000, frameCount: 1000, sampleRate: 16000, skippedBytes: 0, incompleteTailBytes: 0,
  });
});

test("handles frames crossing read chunks", () => {
  const report = inspectAdts(sourceOf(frames(2000, 397)));
  assert.equal(report.frameCount, 2000);
  assert.equal(report.skippedBytes, 0);
});

test("keeps complete frames when the tail is cut", () => {
  const report = inspectAdts(sourceOf(frames(10).subarray(0, 384 * 9 + 100)));
  assert.equal(report.frameCount, 9);
  assert.equal(report.incompleteTailBytes, 100);
});

test("resynchronises after garbage", () => {
  const report = inspectAdts(sourceOf(concat(frames(3), new Uint8Array(50), frames(4))));
  assert.equal(report.frameCount, 7);
  assert.equal(report.skippedBytes, 50);
});

test("reports nothing for empty or foreign data", () => {
  assert.equal(inspectAdts(sourceOf(new Uint8Array(0))).frameCount, 0);
  assert.equal(inspectAdts(sourceOf(new Uint8Array(5000))).frameCount, 0);
});

test("inspects two hours quickly", () => {
  const started = performance.now();
  assert.equal(inspectAdts(sourceOf(frames(112_500))).durationMs, 7_200_000);
  assert.ok(performance.now() - started < 3000);
});

test("reports the offset and start time of each frame", () => {
  const seen: number[][] = [];
  inspectAdts(sourceOf(concat(new Uint8Array(5), frames(3))), (offset, startMs) => seen.push([offset, startMs]));
  assert.deepEqual(seen, [[5, 0], [389, 64], [773, 128]]);
});
