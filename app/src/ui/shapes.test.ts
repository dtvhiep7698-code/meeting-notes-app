import assert from "node:assert/strict";
import test from "node:test";
import { barsPath, cutPoints, hatchPath } from "./shapes.ts";

test("cuts all four corners", () => {
  assert.equal(cutPoints(0, 0, 100, 50, 10), "10,0 90,0 100,10 100,40 90,50 10,50 0,40 0,10");
});

test("repeats hatch marks and centers bars", () => {
  assert.equal(hatchPath(0, 0, 3).match(/M/g)?.length, 3);
  assert.equal(barsPath([{ x: 5, center: 20, height: 10 }]), "M5 15.0v10.0");
});
