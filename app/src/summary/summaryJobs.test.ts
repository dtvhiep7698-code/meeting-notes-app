import assert from "node:assert/strict";
import { test } from "node:test";
import { type SummaryDeps, createSummaryJobs } from "./summaryJobs.ts";

const reply = JSON.stringify({ summary: "They met.", key_points: [], decisions: [], action_items: [] });
const spoken = [{ speaker: null, startMs: 0, text: "Hello." }];
const settle = async () => {
  for (let turn = 0; turn < 5; turn += 1) await new Promise(setImmediate);
};

function setUp() {
  const events: string[] = [];
  const open: ((text: string | null) => void)[] = [];
  const deps: SummaryDeps = {
    complete: () => new Promise((resolve, reject) => {
      events.push("ask");
      open.push((text) => (text === "crash" ? reject(new Error("crash")) : resolve(text)));
    }),
    interrupt: () => open.shift()?.(null),
    close: async () => void events.push("close"),
    onStart: (jobId) => events.push(`start ${jobId}`),
    onIdle: () => events.push("idle"),
    onFinish: () => events.push("finish"),
    version: "model",
    now: () => new Date(0),
  };
  return { events, jobs: createSummaryJobs(deps), answer: (text: string) => open.shift()!(text) };
}

test("Jobs run one at a time and the model is closed after the last", async () => {
  const { events, jobs, answer } = setUp();
  jobs.start("a", spoken);
  jobs.start("b", spoken);
  await settle();
  answer(reply);
  await settle();
  const done = jobs.read("a");
  assert.ok(done?.status === "done");
  assert.equal((done.notes as { generatedAt: string }).generatedAt, "1970-01-01T00:00:00.000Z");
  answer(reply);
  await settle();
  assert.deepEqual(events, ["start a", "ask", "finish", "start b", "ask", "finish", "close", "idle"]);
  assert.equal(jobs.read("unknown"), null);
});

test("A pause frees the model and the same question is asked again afterwards", async () => {
  const { events, jobs, answer } = setUp();
  jobs.start("a", spoken);
  await settle();
  jobs.setPaused(true);
  await settle();
  assert.deepEqual(events, ["start a", "ask", "close"]);
  jobs.setPaused(false);
  await settle();
  answer(reply);
  await settle();
  assert.equal(jobs.read("a")?.status, "done");
});

test("A cancelled job ends, also during a pause, and the next one waits for the pause", async () => {
  const { events, jobs, answer } = setUp();
  jobs.start("a", spoken);
  await settle();
  jobs.setPaused(true);
  await settle();
  jobs.remove("a");
  jobs.start("b", spoken);
  await settle();
  assert.equal(events.filter((event) => event === "ask").length, 1);
  jobs.setPaused(false);
  await settle();
  answer(reply);
  await settle();
  assert.equal(jobs.read("b")?.status, "done");
  assert.equal(events.at(-1), "idle");
});

test("A failure is reported and does not stop the next job", async () => {
  const { jobs, answer } = setUp();
  jobs.start("a", spoken);
  await settle();
  answer("crash");
  await settle();
  assert.deepEqual(jobs.read("a"), { status: "failed", error: "PHONE_FAILED" });
  jobs.start("b", spoken);
  await settle();
  answer(reply);
  await settle();
  assert.equal(jobs.read("b")?.status, "done");
});
