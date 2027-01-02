import { type MeetingNotes, type NotesRequest, parseNotes } from "./notes.ts";
import type { PendingNotes } from "./notesStore.ts";
import { type NotesEngine, type NotesReply, type PcConnection, PcError } from "./pcClient.ts";

export type NotesStage = { kind: "writing"; progress: number } | { kind: "offline" } | { kind: "failed"; reason: string };

export type NotesSnapshot = Readonly<Record<string, NotesStage>>;

export type NotesWriterDeps = {
  connection: () => PcConnection | null;
  loadPending: () => PendingNotes;
  savePending: (pending: PendingNotes) => void;
  loadRequest: (name: string) => NotesRequest;
  loadNotes: (name: string) => MeetingNotes | null;
  saveNotes: (name: string, notes: MeetingNotes) => void;
  deleteNotes: (name: string) => void;
  send: (connection: PcConnection, jobId: string, request: NotesRequest, engine: NotesEngine | null) => Promise<void>;
  readEngine: (connection: PcConnection) => Promise<NotesEngine>;
  read: (connection: PcConnection, jobId: string) => Promise<NotesReply | null>;
  remove: (connection: PcConnection, jobId: string) => Promise<void>;
  createJobId: () => string;
};

export type NotesWriter = ReturnType<typeof createNotesWriter>;

const pollIntervalMs = 2000;
const retryIntervalMs = 15_000;
const maxSends = 2;

const reasonByKind: Partial<Record<PcError["kind"], string>> = {
  noKey: "NO_KEY",
  engineChanged: "ENGINE_CHANGED",
  busy: "BUSY",
  missing: "OLD_PC",
  unauthorized: "UNPAIRED",
  offline: "PC_OFFLINE",
  stopped: "STOPPED",
};

const reasonFor = (error: unknown) => (error instanceof PcError && reasonByKind[error.kind]) || "FAILED";

export function createNotesWriter(deps: NotesWriterDeps) {
  const listeners = new Set<() => void>();
  const running = new Set<string>();
  const sleepers = new Set<() => void>();
  let pending = deps.loadPending();
  let snapshot: NotesSnapshot = Object.fromEntries(Object.keys(pending).map((name) => [name, { kind: "writing", progress: 0 }]));

  const setStage = (name: string, stage: NotesStage | null) => {
    const { [name]: _, ...others } = snapshot;
    snapshot = stage ? { ...others, [name]: stage } : others;
    for (const listener of listeners) listener();
  };

  const setPending = (name: string, job: PendingNotes[string] | null) => {
    const { [name]: _, ...others } = pending;
    pending = job ? { ...others, [name]: job } : others;
    deps.savePending(pending);
  };

  const pause = (ms: number) =>
    new Promise<void>((resolve) => {
      const finish = () => {
        clearTimeout(timer);
        sleepers.delete(finish);
        resolve();
      };
      const timer = setTimeout(finish, ms);
      sleepers.add(finish);
    });

  const wakeSleepers = () => {
    for (const finish of [...sleepers]) finish();
  };

  const removeFromPc = (jobId: string) => {
    const connection = deps.connection();
    if (connection) deps.remove(connection, jobId).catch(() => {});
  };

  const step = async (name: string, { jobId, engine }: PendingNotes[string], sends: number): Promise<"sent" | "wait" | "end"> => {
    const isCurrent = () => pending[name]?.jobId === jobId;
    const connection = deps.connection();
    if (!connection) throw new PcError("unauthorized");
    const reply = await deps.read(connection, jobId);
    if (!isCurrent()) return "end";
    if (reply === null) {
      if (sends >= maxSends) throw new PcError("rejected", "The PC keeps losing the notes");
      await deps.send(connection, jobId, deps.loadRequest(name), engine);
      if (!isCurrent()) {
        removeFromPc(jobId);
        return "end";
      }
      setStage(name, { kind: "writing", progress: 0 });
      return "sent";
    }
    if (reply.status === "writing") {
      const { progress = 0 } = reply;
      const current = snapshot[name];
      if (current?.kind !== "writing" || current.progress !== progress) setStage(name, { kind: "writing", progress });
      return "wait";
    }
    if (reply.status === "done") deps.saveNotes(name, parseNotes(reply.notes));
    setPending(name, null);
    removeFromPc(jobId);
    setStage(name, reply.status === "done" ? null : { kind: "failed", reason: reply.error });
    return "end";
  };

  const run = async (name: string) => {
    const job = pending[name];
    if (!job) return;
    const { jobId } = job;
    if (running.has(jobId)) return;
    running.add(jobId);
    let sends = 0;
    try {
      while (pending[name]?.jobId === jobId) {
        try {
          const outcome = await step(name, job, sends);
          if (outcome === "end") return;
          if (outcome === "sent") sends += 1;
          await pause(pollIntervalMs);
        } catch (error) {
          if (pending[name]?.jobId !== jobId) return;
          if (error instanceof PcError && error.kind === "offline") {
            setStage(name, { kind: "offline" });
            await pause(retryIntervalMs);
            continue;
          }
          setPending(name, null);
          removeFromPc(jobId);
          setStage(name, { kind: "failed", reason: reasonFor(error) });
          return;
        }
      }
    } finally {
      running.delete(jobId);
    }
  };

  const cancel = (name: string) => {
    const job = pending[name];
    if (job) {
      setPending(name, null);
      removeFromPc(job.jobId);
    }
    if (snapshot[name]) setStage(name, null);
    wakeSleepers();
  };

  return {
    read: () => snapshot,
    load: deps.loadNotes,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    async readEngine(): Promise<{ engine: NotesEngine } | { reason: string }> {
      try {
        const connection = deps.connection();
        if (!connection) throw new PcError("unauthorized");
        return { engine: await deps.readEngine(connection) };
      } catch (error) {
        return { reason: reasonFor(error) };
      }
    },
    start(name: string, engine: NotesEngine) {
      if (pending[name]) return;
      setPending(name, { jobId: deps.createJobId(), engine });
      setStage(name, { kind: "writing", progress: 0 });
      void run(name);
    },
    wake() {
      wakeSleepers();
      for (const name of Object.keys(pending)) void run(name);
    },
    cancel,
    forget(name: string) {
      cancel(name);
      deps.deleteNotes(name);
    },
  };
}
