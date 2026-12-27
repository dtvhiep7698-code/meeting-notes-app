import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { type JobStatus, PcError, errorForStatus, uploadPath } from "./pcClient.ts";
import type { QueueEntry } from "./store.ts";
import { type TranscriberDeps, createTranscriber } from "./transcriber.ts";
import type { Transcript } from "./transcript.ts";

const result = { language: "en", durationMs: 1000, segments: [{ speaker: 1, startMs: 0, endMs: 900, text: "Hi." }] };
const connection = { address: "192.168.1.5", token: "secret" };

function setup(overrides: Partial<TranscriberDeps> = {}, startQueue: QueueEntry[] = []) {
  const jobs = new Map<string, JobStatus>();
  const saved = new Map<string, Transcript>();
  const removed: string[] = [];
  const uploads: string[] = [];
  let disk = startQueue;
  let nextId = 0;
  const deps: TranscriberDeps = {
    loadConnection: () => connection,
    saveConnection: () => {},
    loadQueue: () => disk,
    saveQueue: (entries) => {
      disk = entries;
    },
    listTranscripts: () => [],
    saveTranscript: (name, transcript) => saved.set(name, transcript),
    deleteTranscript: (name) => saved.delete(name),
    readJob: async (_, jobId) => jobs.get(jobId) ?? null,
    readResult: async () => result,
    removeJob: async (_, jobId) => {
      removed.push(jobId);
    },
    upload: async (_, { name, jobId }, onProgress) => {
      onProgress(0.5);
      uploads.push(name);
      jobs.set(jobId, { status: "done", progress: 1 });
    },
    createJobId: () => `job-${++nextId}`,
    ...overrides,
  };
  return { transcriber: createTranscriber(deps), jobs, saved, removed, uploads, disk: () => disk };
}

async function settle() {
  for (let i = 0; i < 40; i++) await Promise.resolve();
}

test("sends, saves the transcript, then removes the job from the PC", async () => {
  const { transcriber, saved, removed, disk } = setup();
  transcriber.enqueue("a.aac");
  await settle();
  assert.equal(saved.get("a.aac")?.segments[0]?.text, "Hi.");
  assert.deepEqual(removed, ["job-1"]);
  assert.deepEqual(disk(), []);
  assert.ok(transcriber.read().finished.has("a.aac"));
  assert.deepEqual(transcriber.read().stages, {});
});

test("handles several recordings in order and ignores a double tap", async () => {
  const { transcriber, uploads } = setup();
  for (const name of ["a.aac", "a.aac", "b.aac"]) transcriber.enqueue(name);
  await settle();
  assert.deepEqual(uploads, ["a.aac", "b.aac"]);
});

test("does not send anything before a PC is paired, then starts by itself", async () => {
  const { transcriber, uploads } = setup({ loadConnection: () => null });
  transcriber.enqueue("a.aac");
  await settle();
  assert.deepEqual(uploads, []);
  transcriber.connect(connection);
  await settle();
  assert.deepEqual(uploads, ["a.aac"]);
});

test("keeps the recording waiting while the PC is offline and retries", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    let isOnline = false;
    const { transcriber, saved, disk } = setup({
      readJob: async () => {
        if (!isOnline) throw new PcError("offline");
        return { status: "done", progress: 1 };
      },
    });
    transcriber.enqueue("a.aac");
    await settle();
    assert.equal(transcriber.read().stages["a.aac"]?.kind, "offline");
    assert.equal(disk().length, 1);
    isOnline = true;
    mock.timers.tick(15_000);
    await settle();
    assert.ok(saved.has("a.aac"));
  } finally {
    mock.timers.reset();
  }
});

test("resumes a job after the app restarts without uploading twice", async () => {
  const { transcriber, jobs, saved, uploads } = setup({}, [{ name: "a.aac", jobId: "job-old", isFailed: false }]);
  assert.equal(transcriber.read().stages["a.aac"]?.kind, "waiting");
  jobs.set("job-old", { status: "done", progress: 1 });
  transcriber.wake();
  await settle();
  assert.deepEqual(uploads, []);
  assert.ok(saved.has("a.aac"));
});

test("a failed file does not block the next one and can be retried", async () => {
  let isBroken = true;
  const { transcriber, jobs, saved } = setup({
    upload: async (_, { name, jobId }) => {
      jobs.set(jobId, isBroken && name === "a.aac" ? { status: "failed", error: "InvalidDataError" } : { status: "done", progress: 1 });
    },
  });
  transcriber.enqueue("a.aac");
  transcriber.enqueue("b.aac");
  await settle();
  assert.equal(transcriber.read().stages["a.aac"]?.kind, "failed");
  assert.ok(saved.has("b.aac"));
  isBroken = false;
  transcriber.enqueue("a.aac");
  await settle();
  assert.ok(saved.has("a.aac"));
});

test("cancel during upload aborts it and never saves a transcript", async () => {
  let signal: AbortSignal | undefined;
  const { transcriber, saved, removed } = setup({
    upload: (_, __, ___, uploadSignal) =>
      new Promise((_resolve, reject) => {
        signal = uploadSignal;
        uploadSignal.addEventListener("abort", () => reject(new PcError("offline")));
      }),
  });
  transcriber.enqueue("a.aac");
  await settle();
  transcriber.cancel("a.aac");
  await settle();
  assert.equal(signal?.aborted, true);
  assert.equal(saved.size, 0);
  assert.deepEqual(removed, ["job-1"]);
  assert.deepEqual(transcriber.read().stages, {});
  transcriber.enqueue("a.aac");
  await settle();
  assert.equal(transcriber.read().stages["a.aac"]?.kind, "sending");
});

test("a revoked device stops and asks to pair again", async () => {
  let isKnown = false;
  const { transcriber, saved } = setup({
    readJob: async () => {
      if (!isKnown) throw new PcError("unauthorized");
      return { status: "done", progress: 1 };
    },
  });
  transcriber.enqueue("a.aac");
  await settle();
  assert.equal(transcriber.read().stages["a.aac"]?.kind, "unauthorized");
  isKnown = true;
  transcriber.connect(connection);
  await settle();
  assert.ok(saved.has("a.aac"));
});

test("forgetting the PC cancels waiting work, deleting a recording deletes its transcript", async () => {
  const { transcriber, saved, disk } = setup();
  transcriber.enqueue("a.aac");
  await settle();
  transcriber.forget("a.aac");
  assert.equal(saved.size, 0);
  assert.equal(transcriber.read().finished.size, 0);
  transcriber.enqueue("b.aac");
  transcriber.disconnect();
  await settle();
  assert.equal(transcriber.read().connection, null);
  assert.deepEqual(disk(), []);
  assert.equal(saved.size, 0);
});

test("a disk error while saving is reported as failed, not lost", async () => {
  const { transcriber, disk } = setup({
    saveTranscript: () => {
      throw new Error("disk full");
    },
  });
  transcriber.enqueue("a.aac");
  await settle();
  assert.equal(transcriber.read().stages["a.aac"]?.kind, "failed");
  assert.equal(disk()[0]?.isFailed, true);
});

test("keeps the chosen speaker count through a failure and sends it to the PC", async () => {
  const counts: (number | null | undefined)[] = [];
  let shouldFail = true;
  const { transcriber, disk, jobs } = setup({
    upload: async (_, { jobId, speakerCount }) => {
      counts.push(speakerCount);
      jobs.set(jobId, shouldFail ? { status: "failed", error: "X" } : { status: "done", progress: 1 });
    },
  });
  transcriber.enqueue("a.aac", 3);
  await settle();
  assert.equal(disk()[0]?.speakerCount, 3);
  shouldFail = false;
  transcriber.enqueue("a.aac");
  await settle();
  assert.deepEqual(counts, [3, 3]);
  assert.equal(uploadPath("job-1", 3), "jobs/job-1?speakers=3");
  assert.equal(uploadPath("job-1", null), "jobs/job-1");
});

test("tells a locked pairing apart from a wrong code", () => {
  assert.equal(errorForStatus(403)?.kind, "wrongCode");
  assert.equal(errorForStatus(429)?.kind, "locked");
});
