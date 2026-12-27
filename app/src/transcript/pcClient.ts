export const pcPort = 47865;

export type PcConnection = { address: string; token: string };

export type JobStatus =
  | { status: "queued" | "transcribing" | "done"; progress: number }
  | { status: "failed"; error: string };

export type NotesEngine = "gemma" | "claude";

export type NotesReply = { status: "writing"; progress?: number } | { status: "done"; notes: unknown } | { status: "failed"; error: string };

export class PcError extends Error {
  readonly kind: "offline" | "unauthorized" | "wrongCode" | "locked" | "missing" | "noKey" | "engineChanged" | "busy" | "rejected";

  constructor(kind: PcError["kind"], detail: string = kind) {
    super(detail);
    this.kind = kind;
  }
}

const requestTimeoutMs = 10_000;
const sendNotesTimeoutMs = 60_000;
const probeTimeoutMs = 1500;

export function pcUrl(address: string, path: string): string {
  return `https://${address}:${pcPort}/v1/${path}`;
}

export function uploadPath(jobId: string, speakerCount: number | null | undefined): string {
  return `jobs/${jobId}${speakerCount ? `?speakers=${speakerCount}` : ""}`;
}

export function errorForStatus(status: number): PcError | null {
  if (status >= 200 && status < 300) return null;
  if (status === 401) return new PcError("unauthorized");
  if (status === 403) return new PcError("wrongCode");
  if (status === 404) return new PcError("missing");
  if (status === 409) return new PcError("noKey");
  if (status === 412) return new PcError("engineChanged");
  if (status === 503) return new PcError("busy");
  if (status === 429) return new PcError("locked");
  return new PcError("rejected", `HTTP ${status}`);
}

type RequestOptions = { method?: string; token?: string; body?: string; timeoutMs?: number; signal?: AbortSignal };

async function request(address: string, path: string, options: RequestOptions = {}): Promise<unknown> {
  const { method = "GET", token, body, timeoutMs = requestTimeoutMs, signal } = options;
  const controller = new AbortController();
  const abort = () => controller.abort();
  const timer = setTimeout(abort, timeoutMs);
  if (signal?.aborted) abort();
  signal?.addEventListener("abort", abort);
  try {
    let status: number;
    let text: string;
    try {
      const response = await fetch(pcUrl(address, path), {
        method,
        body,
        signal: controller.signal,
        headers: { ...(token && { Authorization: `Bearer ${token}` }), ...(body && { "Content-Type": "application/json" }) },
      });
      status = response.status;
      text = await response.text();
    } catch (error) {
      throw new PcError("offline", error instanceof Error ? error.message : String(error));
    }
    const failure = errorForStatus(status);
    if (failure) throw failure;
    return text ? JSON.parse(text) : null;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
  }
}

export async function isMeetingNotesPc(address: string, signal?: AbortSignal): Promise<boolean> {
  try {
    const reply = (await request(address, "hello", { timeoutMs: probeTimeoutMs, signal })) as { service?: string } | null;
    return reply?.service === "meeting-notes-pc";
  } catch {
    return false;
  }
}

export async function pairWithPc(address: string, code: string): Promise<PcConnection> {
  const reply = (await request(address, "pair", { method: "POST", body: JSON.stringify({ code }) })) as { token?: unknown } | null;
  if (typeof reply?.token !== "string") throw new PcError("rejected", "No token");
  return { address, token: reply.token };
}

export async function checkSession({ address, token }: PcConnection): Promise<void> {
  await request(address, "session", { token });
}

export async function readNotesEngine({ address, token }: PcConnection): Promise<NotesEngine> {
  const reply = (await request(address, "session", { token })) as { notesEngine?: unknown } | null;
  if (reply?.notesEngine !== "gemma" && reply?.notesEngine !== "claude") throw new PcError("missing");
  return reply.notesEngine;
}

async function readOrNull<T>({ address, token }: PcConnection, path: string): Promise<T | null> {
  try {
    return (await request(address, path, { token })) as T;
  } catch (error) {
    if (error instanceof PcError && error.kind === "missing") return null;
    throw error;
  }
}

export async function readJob(connection: PcConnection, jobId: string): Promise<JobStatus | null> {
  return readOrNull(connection, `jobs/${jobId}`);
}

export async function readNotes(connection: PcConnection, jobId: string): Promise<NotesReply | null> {
  return readOrNull(connection, `notes/${jobId}`);
}

export async function sendNotes({ address, token }: PcConnection, jobId: string, body: string): Promise<void> {
  await request(address, `notes/${jobId}`, { method: "PUT", token, body, timeoutMs: sendNotesTimeoutMs });
}

export async function removeNotes({ address, token }: PcConnection, jobId: string): Promise<void> {
  await request(address, `notes/${jobId}`, { method: "DELETE", token });
}

export async function readResult({ address, token }: PcConnection, jobId: string): Promise<unknown> {
  return request(address, `jobs/${jobId}/result`, { token });
}

export async function removeJob({ address, token }: PcConnection, jobId: string): Promise<void> {
  await request(address, `jobs/${jobId}`, { method: "DELETE", token });
}
