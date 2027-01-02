import type { NotesReply } from "../transcript/pcClient.ts";
import type { NotesRequest } from "../transcript/notes.ts";
import { type Ask, summarize } from "./summarize.ts";

type Spoken = NotesRequest["segments"];

type Job = { id: string; segments: Spoken; reply: NotesReply; isRemoved: boolean };

export type SummaryDeps = {
  complete: (...request: [...Parameters<Ask>, mustStop: () => boolean]) => Promise<string | null>;
  interrupt: () => void;
  close: () => Promise<void>;
  onStart: (jobId: string) => void;
  onIdle: () => void;
  onFinish: () => void;
  version: string;
  now: () => Date;
};

class Removed extends Error {}

export function createSummaryJobs(deps: SummaryDeps) {
  const jobs = new Map<string, Job>();
  const waiting: Job[] = [];
  let current: Job | null = null;
  let isRunning = false;
  let isPaused = false;
  let sleepers: (() => void)[] = [];

  const wake = () => {
    const resting = sleepers;
    sleepers = [];
    for (const resolve of resting) resolve();
  };

  const askFor = (job: Job): Ask => async (...request) => {
    const mustStop = () => isPaused || job.isRemoved;
    while (true) {
      if (isPaused) await deps.close();
      while (isPaused && !job.isRemoved) await new Promise<void>((resolve) => sleepers.push(resolve));
      if (job.isRemoved) throw new Removed();
      const text = await deps.complete(...request, mustStop);
      if (text !== null && !job.isRemoved) return text;
    }
  };

  const write = async (job: Job) => {
    deps.onStart(job.id);
    try {
      const segments = job.segments.map((segment) => ({ ...segment, endMs: segment.startMs }));
      const notes = await summarize(segments, askFor(job), (progress) => {
        job.reply = { status: "writing", progress };
      });
      job.reply = { status: "done", notes: { ...notes, generatedAt: deps.now().toISOString(), modelVersion: deps.version } };
    } catch (error) {
      if (!(error instanceof Removed)) job.reply = { status: "failed", error: "PHONE_FAILED" };
    }
  };

  const run = async () => {
    if (isRunning) return;
    isRunning = true;
    while (waiting.length > 0) {
      while ((current = waiting.shift() ?? null)) {
        if (current.isRemoved) continue;
        await write(current);
        if (!current.isRemoved) deps.onFinish();
      }
      await deps.close().catch(() => {});
    }
    isRunning = false;
    deps.onIdle();
  };

  return {
    start(id: string, segments: Spoken) {
      if (jobs.has(id)) return;
      const job: Job = { id, segments, reply: { status: "writing", progress: 0 }, isRemoved: false };
      jobs.set(id, job);
      waiting.push(job);
      void run();
    },
    read: (id: string): NotesReply | null => jobs.get(id)?.reply ?? null,
    remove(id: string) {
      const job = jobs.get(id);
      if (!job) return;
      job.isRemoved = true;
      jobs.delete(id);
      if (job === current) deps.interrupt();
      wake();
    },
    setPaused(next: boolean) {
      isPaused = next;
      if (!next) wake();
      else if (current) deps.interrupt();
    },
  };
}
