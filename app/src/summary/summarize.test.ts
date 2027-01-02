import assert from "node:assert/strict";
import { test } from "node:test";
import type { Segment } from "../transcript/transcript.ts";
import { findSource, splitSegments, spokenDue, spokenOwner, summarize } from "./summarize.ts";

const segmentsOf = (...texts: string[]): Segment[] => texts.map((text, index) => ({ speaker: null, startMs: index * 1000, endMs: index * 1000 + 900, text }));
const spoken = "Marcus will call the carrier by Friday the eighteenth. I can help, said the speaker. Mary Ann agrees.";
const reply = (change: object = {}) => JSON.stringify({ summary: "They met.", key_points: ["A point."], decisions: [], action_items: [], ...change });

test("An owner is kept only when it is a name spoken in the transcript", () => {
  assert.equal(spokenOwner("Marcus", spoken), "Marcus");
  assert.equal(spokenOwner(" Mary Ann ", spoken), "Mary Ann");
  for (const owner of ["Sarah", "I", "Speaker", "the speaker", "Marcus (offered but declined)", "null", "", null]) assert.equal(spokenOwner(owner, spoken), null);
});

test("A deadline is kept only when its words were spoken and name a time", () => {
  assert.equal(spokenDue("by Friday", spoken), "by Friday");
  assert.equal(spokenDue("Friday the eighteenth", spoken), "Friday the eighteenth");
  for (const due of ["Monday", "2024-01-15", "Will do (by 03:23)", "the carrier", "", null]) assert.equal(spokenDue(due, spoken), null);
});

test("A task points to the line that shares the most words, or to none", () => {
  const segments = segmentsOf("The website was slow.", "Marcus please call the carrier.", "Goodbye everyone.");
  assert.deepEqual(findSource("Call the carrier about delays // Marcus", segments), [1000]);
  assert.deepEqual(findSource("Book hotel rooms", segments), []);
});

test("Long transcripts are split evenly without losing or reordering lines", () => {
  const segments = segmentsOf(...Array.from({ length: 101 }, (_, index) => `line ${index} ${"x".repeat(90)}`));
  const parts = splitSegments(segments, 3000);
  assert.deepEqual(parts.flat(), segments);
  assert.equal(parts.length, 4);
  for (const part of parts) assert.ok(part.length > 20);
  assert.equal(splitSegments(segmentsOf("short"), 3000).length, 1);
  assert.deepEqual(splitSegments(segmentsOf("y".repeat(9000), "end"), 3000).flat().length, 2);
});

test("A short meeting needs one question and invented details are removed", async () => {
  const progress: number[] = [];
  const notes = await summarize(segmentsOf(spoken), async () => reply({
    key_points: ["A point.", "a point", " "],
    action_items: [{ text: "Call the carrier.", owner: "Marcus", due: "Friday" }, { text: "Fix the site.", owner: "John", due: "2024-01-15" }],
  }), (ratio) => progress.push(ratio));
  assert.deepEqual(notes.keyPoints, ["A point."]);
  assert.deepEqual(notes.actionItems.map(({ owner, dueText }) => [owner, dueText]), [["Marcus", "Friday"], [null, null]]);
  assert.deepEqual(progress, [1]);
});

test("A name or deadline spoken far from the task is left out", async () => {
  const segments = segmentsOf("Omar will make the test account on Monday.", "Thanks.", "Next topic.", "They asked about video calls.", "Tell the clinic no video calls in this version.", "I will on Wednesday.");
  const notes = await summarize(segments, async () => reply({ action_items: [
    { text: "Tell the clinic no video calls.", owner: "Omar", due: "Wednesday" },
    { text: "Make the test account.", owner: "Omar", due: "Monday" },
    { text: "Order lunch.", owner: "Omar", due: "Monday" },
  ] }), () => {});
  assert.deepEqual(notes.actionItems.map(({ owner, dueText }) => [owner, dueText]), [[null, "Wednesday"], ["Omar", "Monday"], [null, null]]);
});

test("A long meeting is read in parts and gets one joined summary", async () => {
  const prompts: string[] = [];
  const notes = await summarize(segmentsOf(...Array.from({ length: 130 }, () => "z".repeat(99))), async (_, prompt) => {
    prompts.push(prompt);
    return prompt.startsWith("Transcript") ? reply({ summary: `Part ${prompts.length}.`, key_points: [`Point ${prompts.length}.`] }) : JSON.stringify({ summary: "All of it." });
  }, () => {});
  assert.equal(prompts.length, 4);
  assert.equal(prompts[3], "- Part 1.\n- Part 2.\n- Part 3.");
  assert.equal(notes.summary, "All of it.");
  assert.deepEqual(notes.keyPoints, ["Point 1.", "Point 2.", "Point 3."]);
});

test("A reply that is cut off is asked again in halves, then given up", async () => {
  let calls = 0;
  const notes = await summarize(segmentsOf("one", "two", "three", "four"), async () => (++calls === 1 ? '{"summary": "They' : reply({ key_points: [`Point ${calls}.`] })), () => {});
  assert.equal(calls, 4);
  assert.deepEqual(notes.keyPoints, ["Point 2.", "Point 3."]);
  await assert.rejects(summarize(segmentsOf("one", "two", "three", "four"), async () => "{", () => {}));
});
