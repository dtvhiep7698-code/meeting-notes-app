import { minimumSpecs, summaryModel } from "./model.ts";
import { type Shortfall, type Specs, findShortfalls } from "./specs.ts";

export type Download = { status: "running" | "waiting" | "downloaded" | "failed"; reason: number; bytes: number };

export type ModelFailure = "storage" | "damaged" | "download";

export type ModelState =
  | { kind: "absent"; shortfalls: Shortfall[]; failure: ModelFailure | null }
  | { kind: "downloading"; ratio: number; isWaiting: boolean }
  | { kind: "checking" }
  | { kind: "ready" };

export type ModelDeps = {
  specs: () => Specs;
  modelPath: () => string | null;
  startDownload: (url: string, title: string) => void;
  readDownload: () => Download | null;
  removeDownload: () => void;
  finishDownload: (bytes: number, sha256: string) => Promise<boolean>;
  removeModel: () => void;
};

const insufficientSpace = 1006;
const pollIntervalMs = 1000;

export function createModelStore(deps: ModelDeps) {
  const listeners = new Set<() => void>();
  let timer: ReturnType<typeof setInterval> | null = null;
  let isChecking = false;

  const absent = (failure: ModelFailure | null): ModelState => ({ kind: "absent", shortfalls: findShortfalls(deps.specs()), failure });

  const discard = (failure: ModelFailure): ModelState => {
    deps.removeDownload();
    return absent(failure);
  };

  const inspect = (): ModelState => {
    if (isChecking) return { kind: "checking" };
    if (deps.modelPath()) return { kind: "ready" };
    const download = deps.readDownload();
    if (!download) return absent(state?.kind === "absent" ? state.failure : null);
    if (download.status === "failed") return discard(download.reason === insufficientSpace ? "storage" : "download");
    if (download.status === "downloaded") {
      void check();
      return { kind: "checking" };
    }
    const { freeBytes } = deps.specs();
    if (freeBytes === null || freeBytes < minimumSpecs.spareBytes / 2) return discard("storage");
    return { kind: "downloading", ratio: download.bytes / summaryModel.bytes, isWaiting: download.status === "waiting" };
  };

  const publish = (next: ModelState) => {
    if (JSON.stringify(next) === JSON.stringify(state)) return;
    state = next;
    for (const listener of listeners) listener();
  };

  const check = async () => {
    isChecking = true;
    const isSaved = await deps.finishDownload(summaryModel.bytes, summaryModel.sha256).catch(() => false);
    isChecking = false;
    publish(isSaved ? { kind: "ready" } : discard("damaged"));
  };

  let state: ModelState | null = null;
  const refresh = () => publish(inspect());

  return {
    read: (): ModelState => (state ??= inspect()),
    subscribe(listener: () => void) {
      listeners.add(listener);
      timer ??= setInterval(refresh, pollIntervalMs);
      return () => {
        listeners.delete(listener);
        if (listeners.size > 0 || !timer) return;
        clearInterval(timer);
        timer = null;
      };
    },
    download(title: string) {
      const shortfalls = findShortfalls(deps.specs());
      if (shortfalls.length > 0) return publish({ kind: "absent", shortfalls, failure: null });
      deps.startDownload(summaryModel.url, title);
      refresh();
    },
    cancel() {
      deps.removeDownload();
      publish(absent(null));
    },
    remove() {
      deps.removeModel();
      publish(absent(null));
    },
  };
}
