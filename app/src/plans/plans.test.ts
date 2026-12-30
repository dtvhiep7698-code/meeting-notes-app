import assert from "node:assert/strict";
import { test } from "node:test";
import { hoursLastMonth, paidPlans, suggestPlan, yearlySaving } from "./plans.ts";

const now = new Date("2026-12-29T00:00:00.000Z");
const hour = 21_600_000;

test("counts only recordings from the last 30 days", () => {
  const recordings = [
    { name: "2026-12-28T10-00-00-000Z.aac", size: 2 * hour },
    { name: "2026-12-01T10-00-00-000Z.aac", size: hour },
    { name: "2026-11-20T10-00-00-000Z.aac", size: 50 * hour },
    { name: "imported.aac", size: 50 * hour },
  ];
  assert.equal(hoursLastMonth(recordings, now), 3);
  assert.equal(hoursLastMonth([], now), 0);
});

test("suggests the smallest plan that covers the hours", () => {
  assert.equal(suggestPlan(0).key, "basic");
  assert.equal(suggestPlan(20).key, "basic");
  assert.equal(suggestPlan(20.1).key, "pro");
  assert.equal(suggestPlan(500).key, "pro");
});

test("never overstates the yearly saving", () => {
  assert.deepEqual(paidPlans.map(yearlySaving), [16, 16]);
});
