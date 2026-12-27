import assert from "node:assert/strict";
import test from "node:test";
import { createMeter } from "./meter.ts";

test("notifies subscribers until they leave and resets to idle", () => {
  const meter = createMeter();
  let calls = 0;
  const leave = meter.subscribe(() => { calls += 1; });
  const reading = { elapsedMs: 200, levelDb: -20, history: [0.5] };
  meter.update(reading);
  assert.equal(meter.read(), reading);
  leave();
  meter.reset();
  assert.equal(calls, 1);
  assert.deepEqual(meter.read(), { elapsedMs: 0, levelDb: null, history: [] });
});
