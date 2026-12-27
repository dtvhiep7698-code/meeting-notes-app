import assert from "node:assert/strict";
import test from "node:test";
import { cleanTitle, documentTitle, maxTitleLength, parseTitles, renameRecordings, shareName, titleOf, withoutTitles } from "./titles.ts";

const first = "2026-12-24T09-00-00-000Z.aac";
const second = "2026-12-25T09-00-00-000Z.aac";
const third = "2026-12-26T09-00-00-000Z.m4a";

test("one recording gets the name without a number", () => {
  assert.deepEqual(renameRecordings({ [second]: "Old" }, [first], "  Team \n sync "), { [second]: "Old", [first]: "Team sync" });
});

test("several recordings are numbered from the oldest, whatever the order they were chosen in", () => {
  assert.deepEqual(renameRecordings({}, [third, first, second], "Sync"), { [first]: "Sync_1", [second]: "Sync_2", [third]: "Sync_3" });
});

test("numbers go past nine in time order", () => {
  const names = Array.from({ length: 12 }, (_, index) => `2026-12-${String(index + 10)}T09-00-00-000Z.aac`);
  const titles = renameRecordings({}, [...names].reverse(), "A");
  assert.deepEqual(names.map((name) => titles[name]), names.map((_, index) => `A_${index + 1}`));
});

test("a full length name keeps its number", () => {
  const titles = renameRecordings({}, [first, second], "x".repeat(200));
  assert.equal(titles[second], `${"x".repeat(maxTitleLength)}_2`);
});

test("an empty name brings back the date and leaves the others alone", () => {
  const titles = renameRecordings({ [first]: "A", [second]: "B" }, [first], "   ");
  assert.deepEqual(titles, { [second]: "B" });
  assert.match(titleOf(titles, first), /^\d\d\/12\/2026 /);
});

test("deleting recordings drops their names", () => {
  assert.deepEqual(withoutTitles({ [first]: "A", [second]: "B" }, [first]), { [second]: "B" });
});

test("a shared file name has no forbidden characters", () => {
  assert.equal(shareName({ [first]: "Q1/Q2: plan?" }, first), "Q1_Q2_ plan_");
  assert.equal(shareName({ [first]: "../.." }, first), "_");
  assert.equal(shareName({ [first]: "..." }, first), "2026-12-24T09-00-00-000Z");
  assert.equal(shareName({}, first), "2026-12-24T09-00-00-000Z");
  assert.equal(shareName({ [first]: "Họp nhóm" }, first), "Họp nhóm");
});

test("a document title keeps the date", () => {
  assert.match(documentTitle({ [first]: "Sync" }, first), /^Sync \(\d\d\/12\/2026 \d\d:00:00\)$/);
});

test("damaged saved names are ignored", () => {
  assert.deepEqual(parseTitles({ [first]: "A", [second]: 4, [third]: "" }), { [first]: "A" });
  assert.deepEqual(parseTitles([1]), {});
  assert.deepEqual(parseTitles(null), {});
  assert.equal(cleanTitle("\t\n"), "");
});
