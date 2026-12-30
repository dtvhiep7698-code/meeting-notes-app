import assert from "node:assert/strict";
import { test } from "node:test";
import { dictionaries } from "../i18n/strings.ts";
import { findFirst, neighborsOf, normalizeAddress } from "./address.ts";
import { countSpeakers, parseTranscript, renameSpeaker, speakerLabel, transcriptText } from "./transcript.ts";

const labels = dictionaries.en.transcript;
const raw = {
  language: "en",
  durationMs: 65_000,
  segments: [
    { speaker: 1, startMs: 0, endMs: 1000, text: "Hello." },
    { speaker: 2, startMs: 61_000, endMs: 62_000, text: "Hi." },
    { speaker: null, startMs: 63_000, endMs: 64_000, text: "Noise." },
  ],
};

test("renames one speaker everywhere and returns to the default when cleared", () => {
  const renamed = renameSpeaker(parseTranscript(raw), 2, "  Anna ");
  assert.equal(transcriptText("Title", renamed, labels), "Title\n\n[00:00:00] Speaker 1: Hello.\n[00:01:01] Anna: Hi.\n[00:01:03] Unknown speaker: Noise.\n");
  assert.deepEqual(parseTranscript(JSON.parse(JSON.stringify(renamed))), renamed);
  assert.equal(speakerLabel(renameSpeaker(renamed, 2, " "), 2, labels), "Speaker 2");
  assert.equal(countSpeakers(renamed), 2);
});

test("leaves speaker names out when the transcript has none", () => {
  const plain = parseTranscript({ ...raw, segments: [{ speaker: null, startMs: 61_000, endMs: 62_000, text: "Hello." }] });
  assert.equal(transcriptText("Title", plain, labels), "Title\n\n[00:01:01] Hello.\n");
});

test("rejects broken transcripts", () => {
  for (const value of [null, [], {}, { ...raw, segments: [{ speaker: "1", startMs: 0, endMs: 1, text: "x" }] }, { ...raw, segments: [{ speaker: 1, startMs: 0, text: "x" }] }]) {
    assert.throws(() => parseTranscript(value));
  }
});

test("accepts only private addresses", () => {
  assert.equal(normalizeAddress(" 192.168.1.020 "), "192.168.1.20");
  assert.equal(normalizeAddress("10.0.0.7"), "10.0.0.7");
  for (const bad of ["8.8.8.8", "172.32.0.1", "192.168.1", "192.168.1.256", "evil.com", "", "192.168.1.1/x"]) assert.equal(normalizeAddress(bad), null);
});

test("searches the neighbours, stops at the first match and never probes itself", async () => {
  const candidates = neighborsOf("192.168.1.7");
  assert.equal(candidates.length, 253);
  assert.ok(!candidates.includes("192.168.1.7"));
  assert.deepEqual(neighborsOf("0.0.0.0"), []);
  const probed: string[] = [];
  const probe = async (address: string) => {
    probed.push(address);
    return address === "192.168.1.40";
  };
  assert.equal(await findFirst(candidates, probe, () => {}), "192.168.1.40");
  assert.ok(probed.length < 120);
  assert.equal(await findFirst(candidates, async () => { throw new Error("down"); }, () => {}), null);
});
