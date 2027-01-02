import assert from "node:assert/strict";
import { test } from "node:test";
import { type Specs, findShortfalls } from "./specs.ts";

const phone: Specs = { androidVersion: 33, chips: ["arm64-v8a", "armeabi-v7a"], ramBytes: 3_700_000_000, freeBytes: 20_000_000_000 };
const kindsOf = (change: Partial<Specs>) => findShortfalls({ ...phone, ...change }).map(({ kind, found }) => [kind, found]);

test("A 4 GB phone passes", () => assert.deepEqual(kindsOf({}), []));

test("Each missing requirement is named with what the phone has", () => {
  assert.deepEqual(kindsOf({ androidVersion: 29 }), [["android", "API 29"]]);
  assert.deepEqual(kindsOf({ chips: ["armeabi-v7a"] }), [["chip", "armeabi-v7a"]]);
  assert.deepEqual(kindsOf({ ramBytes: 2_800_000_000 }), [["ram", "2.8 GB"]]);
  assert.deepEqual(kindsOf({ freeBytes: 2_000_000_000 }), [["storage", "2.0 GB"]]);
});

test("Specs that cannot be read do not count as enough", () => {
  assert.deepEqual(kindsOf({ ramBytes: null, freeBytes: null, chips: [], androidVersion: 0 }), [["android", null], ["chip", null], ["ram", null], ["storage", null]]);
});
