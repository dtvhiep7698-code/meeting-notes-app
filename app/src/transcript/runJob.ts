import { type JobStatus, PcError } from "./pcClient.ts";
import { type Transcript, parseTranscript } from "./transcript.ts";

export type JobStage =
  | { kind: "waiting" }
  | { kind: "sending"; progress: number }
  | { kind: "queued" }
  | { kind: "transcribing"; progress: number }
  | { kind: "offline" }
  | { kind: "unauthorized" }
  | { kind: "failed" };

export type JobDeps = {
  read: () => Promise<JobStatus | null>;
  upload: (onProgress: (ratio: number) => void) => Promise<void>;
  readResult: () => Promise<unknown>;
  wait: () => Promise<void>;
  isCancelled: () => boolean;
  onStage: (stage: JobStage) => void;
};

const maxUploads = 2;

export async function runJob(deps: JobDeps): Promise<Transcript | null> {
  let uploads = 0;
  let isFirstRead = true;
  while (!deps.isCancelled()) {
    const job = await deps.read();
    if (deps.isCancelled()) return null;
    const isOldFailure = job?.status === "failed" && isFirstRead;
    isFirstRead = false;
    if (job === null || isOldFailure) {
      if (uploads >= maxUploads) throw new PcError("rejected", "The PC keeps losing the file");
      uploads += 1;
      deps.onStage({ kind: "sending", progress: 0 });
      await deps.upload((progress) => deps.onStage({ kind: "sending", progress }));
      deps.onStage({ kind: "queued" });
      continue;
    }
    if (job.status === "failed") throw new PcError("rejected", job.error);
    if (job.status === "done") {
      const transcript = parseTranscript(await deps.readResult());
      return deps.isCancelled() ? null : transcript;
    }
    deps.onStage(job.status === "queued" ? { kind: "queued" } : { kind: "transcribing", progress: job.progress });
    await deps.wait();
  }
  return null;
}
