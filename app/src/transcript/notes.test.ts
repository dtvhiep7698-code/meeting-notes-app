import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { dictionaries } from "../i18n/strings.ts";
import { type MeetingNotes, buildNotesRequest, localIso, notesText, parseNotes, withSpeakerNames } from "./notes.ts";
import type { PendingNotes } from "./notesStore.ts";
import { type NotesWriterDeps, createNotesWriter } from "./notesWriter.ts";
import { type NotesReply, PcError, errorForStatus } from "./pcClient.ts";
import type { Transcript } from "./transcript.ts";

const notes: MeetingNotes = {
  summary: "Speaker 1 met Speaker 12.",
  keyPoints: ["Quote"],
  decisions: [],
  actionItems: [
    { text: "Send the quote", owner: "Speaker 1", dueText: "this Friday", dueDate: "2026-12-25", sourceMs: [1200, 61_000] },
    { text: "Review", owner: null, dueText: null, dueDate: null, sourceMs: [0] },
  ],
  openQuestions: ["Who reviews?"],
  generatedAt: "2026-12-24T10:00:00+07:00",
  modelVersion: "claude-opus-5-6",
};
const connection = { address: "192.168.1.5", token: "secret" };
const transcript: Transcript = { language: "en", durationMs: 9000, segments: [{ speaker: 1, startMs: 10.4, endMs: 900, text: "Hi." }], speakerNames: { 1: "Anna" } };

test("sends the local start time and numbers, never the names given on the phone", () => {
  const request = buildNotesRequest("2026-12-24T02-00-00-000Z.aac", transcript);
  assert.equal(new Date(request.startedAt!).toISOString(), "2026-12-24T02:00:00.000Z");
  assert.deepEqual(request.segments, [{ speaker: 1, startMs: 10, text: "Hi." }]);
  assert.doesNotMatch(JSON.stringify(request), /Anna/);
  assert.equal(buildNotesRequest("old.aac", transcript).startedAt, null);
  assert.equal(localIso(new Date("2026-12-24T20:30:00Z"), 420), "2026-12-25T03:30:00+07:00");
  assert.equal(localIso(new Date("2026-12-24T02:00:00Z"), -210), "2026-12-23T22:30:00-03:30");
});

test("shows the names given on the phone without touching the saved notes", () => {
  const named = withSpeakerNames(notes, { 1: "Anna" });
  assert.equal(named.summary, "Anna met Speaker 12.");
  assert.equal(named.actionItems[0]?.owner, "Anna");
  assert.equal(named.actionItems[1]?.owner, null);
  assert.equal(notes.actionItems[0]?.owner, "Speaker 1");
});

test("exports readable text and marks what was not stated", () => {
  assert.equal(
    notesText("Title", notes, dictionaries.en.notes),
    "Title\n\nSummary\nSpeaker 1 met Speaker 12.\n\nKey points\n- Quote\n\nAction items\n- Send the quote (Owner: Speaker 1; Due: this Friday (25/12/2026)) [00:00:01, 00:01:01]\n- Review (Owner: not stated; Due: not stated) [00:00:00]\n\nOpen questions\n- Who reviews?\n",
  );
});

test("rejects broken notes", () => {
  assert.deepEqual(parseNotes(JSON.parse(JSON.stringify(notes))), notes);
  for (const value of [null, [], {}, { ...notes, decisions: "x" }, { ...notes, actionItems: [{ text: "x" }] }, { ...notes, summary: 1 }]) assert.throws(() => parseNotes(value));
});

function setup(overrides: Partial<NotesWriterDeps> = {}, disk: PendingNotes = {}) {
  const replies = new Map<string, NotesReply>();
  const saved = new Map<string, MeetingNotes>();
  const sent: string[] = [];
  const removed: string[] = [];
  let pending = disk;
  let nextId = 0;
  const writer = createNotesWriter({
    connection: () => connection,
    loadPending: () => pending,
    savePending: (value) => {
      pending = value;
    },
    loadRequest: (name) => buildNotesRequest(name, transcript),
    loadNotes: (name) => saved.get(name) ?? null,
    saveNotes: (name, value) => saved.set(name, value),
    deleteNotes: (name) => saved.delete(name),
    send: async (_, jobId) => {
      sent.push(jobId);
      replies.set(jobId, { status: "writing" });
    },
    read: async (_, jobId) => replies.get(jobId) ?? null,
    remove: async (_, jobId) => {
      removed.push(jobId);
    },
    readEngine: async () => "gemma",
    createJobId: () => `job-${++nextId}`,
    ...overrides,
  });
  return { writer, replies, saved, sent, removed, pending: () => pending };
}

async function settle() {
  for (let i = 0; i < 40; i++) await Promise.resolve();
}

test("writes, saves, then removes the notes from the PC, and ignores a double tap", async () => {
  const { writer, replies, saved, sent, removed, pending } = setup();
  writer.start("a.aac", "gemma");
  writer.start("a.aac", "gemma");
  await settle();
  assert.deepEqual(sent, ["job-1"]);
  assert.equal(writer.read()["a.aac"]?.kind, "writing");
  replies.set("job-1", { status: "done", notes });
  writer.wake();
  await settle();
  assert.deepEqual(saved.get("a.aac"), notes);
  assert.deepEqual(removed, ["job-1"]);
  assert.deepEqual(writer.read(), {});
  assert.deepEqual(pending(), {});
});

test("after a restart it collects paid notes without sending again", async () => {
  const { writer, replies, saved, sent } = setup({}, { "a.aac": { jobId: "job-old", engine: "claude" } });
  assert.equal(writer.read()["a.aac"]?.kind, "writing");
  replies.set("job-old", { status: "done", notes });
  writer.wake();
  await settle();
  assert.deepEqual(sent, []);
  assert.ok(saved.has("a.aac"));
});

test("a failure gives its reason, keeps older notes and can be retried", async () => {
  const { writer, replies, saved, sent } = setup();
  saved.set("a.aac", notes);
  writer.start("a.aac", "gemma");
  await settle();
  replies.set("job-1", { status: "failed", error: "NO_CREDIT" });
  writer.wake();
  await settle();
  assert.deepEqual(writer.read()["a.aac"], { kind: "failed", reason: "NO_CREDIT" });
  assert.ok(saved.has("a.aac"));
  writer.start("a.aac", "gemma");
  await settle();
  assert.deepEqual(sent, ["job-1", "job-2"]);
  writer.cancel("a.aac");
});

test("explains a missing key, an old PC app, a lost pairing and a full queue", async () => {
  for (const [status, reason] of [[409, "NO_KEY"], [412, "ENGINE_CHANGED"], [404, "OLD_PC"], [401, "UNPAIRED"], [503, "BUSY"], [500, "FAILED"]] as const) {
    const { writer, pending } = setup({ send: async () => { throw errorForStatus(status); } });
    writer.start("a.aac", "gemma");
    await settle();
    assert.deepEqual(writer.read()["a.aac"], { kind: "failed", reason });
    assert.deepEqual(pending(), {});
    assert.ok(dictionaries.en.notes.failures[reason]);
  }
  const unpaired = setup({ connection: () => null });
  unpaired.writer.start("a.aac", "gemma");
  await settle();
  assert.deepEqual(unpaired.writer.read()["a.aac"], { kind: "failed", reason: "UNPAIRED" });
});

test("sends the engine the user agreed to, and shows progress", async () => {
  const engines: unknown[] = [];
  const { writer, replies } = setup({ send: async (_, jobId, __, engine) => { engines.push(engine); replies.set(jobId, { status: "writing", progress: 0.4 }); } });
  writer.start("a.aac", "claude");
  await settle();
  writer.wake();
  await settle();
  assert.deepEqual(engines, ["claude"]);
  assert.deepEqual(writer.read()["a.aac"], { kind: "writing", progress: 0.4 });
  writer.cancel("a.aac");
});

test("says which engine the PC uses, or why it cannot tell", async () => {
  assert.deepEqual(await setup().writer.readEngine(), { engine: "gemma" });
  assert.deepEqual(await setup({ connection: () => null }).writer.readEngine(), { reason: "UNPAIRED" });
  for (const [kind, reason] of [["missing", "OLD_PC"], ["offline", "PC_OFFLINE"], ["rejected", "FAILED"]] as const) {
    assert.deepEqual(await setup({ readEngine: async () => { throw new PcError(kind); } }).writer.readEngine(), { reason });
    assert.ok(dictionaries.en.notes.failures[reason]);
  }
});

test("waits while the PC is offline, then continues", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    let isOnline = false;
    const { writer, saved } = setup({
      read: async () => {
        if (!isOnline) throw new PcError("offline");
        return { status: "done", notes };
      },
    });
    writer.start("a.aac", "gemma");
    await settle();
    assert.equal(writer.read()["a.aac"]?.kind, "offline");
    isOnline = true;
    mock.timers.tick(15_000);
    await settle();
    assert.ok(saved.has("a.aac"));
  } finally {
    mock.timers.reset();
  }
});

test("cancel and forget leave nothing behind, even while sending", async () => {
  let finishSend = () => {};
  const { writer, saved, removed, pending } = setup({ send: () => new Promise((resolve) => { finishSend = resolve; }) });
  saved.set("a.aac", notes);
  writer.start("a.aac", "gemma");
  await settle();
  writer.forget("a.aac");
  finishSend();
  await settle();
  assert.equal(saved.size, 0);
  assert.deepEqual(writer.read(), {});
  assert.deepEqual(pending(), {});
  assert.deepEqual(removed, ["job-1", "job-1"]);
});

test("stops after the PC loses the notes twice", async () => {
  const { writer, sent } = setup({ send: async (_, jobId) => { sent.push(jobId); } });
  writer.start("a.aac", "gemma");
  for (let round = 0; round < 4; round++) {
    await settle();
    writer.wake();
  }
  await settle();
  assert.equal(sent.length, 2);
  assert.deepEqual(writer.read()["a.aac"], { kind: "failed", reason: "FAILED" });
});
