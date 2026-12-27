import { type JobStatus, type PcConnection, PcError } from "./pcClient.ts";
import { type JobStage, runJob } from "./runJob.ts";
import type { QueueEntry } from "./store.ts";
import type { Transcript } from "./transcript.ts";

export type TranscriberSnapshot = {
  connection: PcConnection | null;
  stages: Readonly<Record<string, JobStage>>;
  finished: ReadonlySet<string>;
};

export type TranscriberDeps = {
  loadConnection: () => PcConnection | null;
  saveConnection: (connection: PcConnection | null) => void;
  loadQueue: () => QueueEntry[];
  saveQueue: (entries: QueueEntry[]) => void;
  listTranscripts: () => string[];
  saveTranscript: (name: string, transcript: Transcript) => void;
  deleteTranscript: (name: string) => void;
  readJob: (connection: PcConnection, jobId: string) => Promise<JobStatus | null>;
  readResult: (connection: PcConnection, jobId: string) => Promise<unknown>;
  removeJob: (connection: PcConnection, jobId: string) => Promise<void>;
  upload: (connection: PcConnection, entry: QueueEntry, onProgress: (ratio: number) => void, signal: AbortSignal) => Promise<void>;
  createJobId: () => string;
};

export type Transcriber = ReturnType<typeof createTranscriber>;

const pollIntervalMs = 2000;
const retryIntervalMs = 15_000;

function without<T>(record: Readonly<Record<string, T>>, key: string): Record<string, T> {
  const { [key]: _, ...rest } = record;
  return rest;
}

export function createTranscriber(deps: TranscriberDeps) {
  const listeners = new Set<() => void>();
  let queue = deps.loadQueue();
  let snapshot: TranscriberSnapshot = {
    connection: deps.loadConnection(),
    stages: Object.fromEntries(queue.map(({ name, isFailed }) => [name, { kind: isFailed ? "failed" : "waiting" }])),
    finished: new Set(deps.listTranscripts()),
  };
  let isRunning = false;
  let current: { jobId: string; controller: AbortController } | null = null;
  let wakeUp: () => void = () => {};

  const update = (change: Partial<TranscriberSnapshot>) => {
    snapshot = { ...snapshot, ...change };
    for (const listener of listeners) listener();
  };

  const setStage = (name: string, stage: JobStage) => update({ stages: { ...snapshot.stages, [name]: stage } });

  const setQueue = (entries: QueueEntry[]) => {
    queue = entries;
    deps.saveQueue(entries);
  };

  const pause = (ms: number) =>
    new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, ms);
      wakeUp = () => {
        clearTimeout(timer);
        resolve();
      };
    });

  const isWaiting = (jobId: string) => queue.some((entry) => entry.jobId === jobId);

  const drop = (name: string) => {
    const entry = queue.find((candidate) => candidate.name === name);
    if (!entry) return;
    setQueue(queue.filter((candidate) => candidate !== entry));
    update({ stages: without(snapshot.stages, name) });
    if (current?.jobId === entry.jobId) current.controller.abort();
    if (snapshot.connection) deps.removeJob(snapshot.connection, entry.jobId).catch(() => {});
    wakeUp();
  };

  const process = async (connection: PcConnection, entry: QueueEntry) => {
    const controller = new AbortController();
    current = { jobId: entry.jobId, controller };
    const { name, jobId } = entry;
    try {
      const transcript = await runJob({
        read: () => deps.readJob(connection, jobId),
        readResult: () => deps.readResult(connection, jobId),
        upload: (onProgress) => deps.upload(connection, entry, onProgress, controller.signal),
        wait: () => pause(pollIntervalMs),
        isCancelled: () => controller.signal.aborted || !isWaiting(jobId),
        onStage: (stage) => {
          if (isWaiting(jobId)) setStage(name, stage);
        },
      });
      if (transcript === null) return;
      deps.saveTranscript(name, transcript);
      setQueue(queue.filter((candidate) => candidate.jobId !== jobId));
      update({ stages: without(snapshot.stages, name), finished: new Set([...snapshot.finished, name]) });
      deps.removeJob(connection, jobId).catch(() => {});
    } finally {
      current = null;
    }
  };

  const run = async () => {
    if (isRunning) return;
    isRunning = true;
    try {
      while (snapshot.connection) {
        const entry = queue.find(({ isFailed }) => !isFailed);
        if (!entry) break;
        const connection = snapshot.connection;
        try {
          await process(connection, entry);
        } catch (error) {
          if (!isWaiting(entry.jobId)) continue;
          const kind = error instanceof PcError ? error.kind : "rejected";
          if (kind === "offline") {
            setStage(entry.name, { kind: "offline" });
            await pause(retryIntervalMs);
          } else if (kind === "unauthorized") {
            setStage(entry.name, { kind: "unauthorized" });
            if (snapshot.connection === connection) break;
          } else {
            setQueue(queue.map((candidate) => (candidate.jobId === entry.jobId ? { ...candidate, isFailed: true } : candidate)));
            setStage(entry.name, { kind: "failed" });
          }
        }
      }
    } finally {
      isRunning = false;
    }
  };

  return {
    read: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    wake() {
      wakeUp();
      void run();
    },
    connect(connection: PcConnection) {
      deps.saveConnection(connection);
      update({ connection });
      wakeUp();
      void run();
    },
    disconnect() {
      for (const { name } of queue) drop(name);
      deps.saveConnection(null);
      update({ connection: null });
    },
    enqueue(name: string, speakerCount: number | null = null) {
      const existing = queue.find((entry) => entry.name === name);
      if (existing && !existing.isFailed) return;
      const entry = { name, jobId: existing?.jobId ?? deps.createJobId(), isFailed: false, speakerCount: existing?.speakerCount ?? speakerCount };
      setQueue([...queue.filter((candidate) => candidate !== existing), entry]);
      setStage(name, { kind: "waiting" });
      void run();
    },
    cancel: drop,
    forget(name: string) {
      drop(name);
      deps.deleteTranscript(name);
      update({ finished: new Set([...snapshot.finished].filter((candidate) => candidate !== name)) });
    },
  };
}
