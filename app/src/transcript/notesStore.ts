import { Directory, File, Paths } from "expo-file-system";
import { recoverPartials, writeSafely } from "../safeFile.ts";
import { type MeetingNotes, parseNotes } from "./notes.ts";
import type { NotesEngine } from "./pcClient.ts";

export type PendingNotes = Record<string, { jobId: string; engine: NotesEngine | null }>;

function directory(): Directory {
  const target = new Directory(Paths.document, "Notes");
  if (!target.exists) target.create({ intermediates: true });
  return target;
}

const pendingName = "pending";

function write(name: string, value: unknown): void {
  writeSafely(directory(), `${name}.json`, JSON.stringify(value));
}

function readJson(name: string): unknown {
  const file = new File(directory(), `${name}.json`);
  if (!file.exists) return null;
  try {
    return JSON.parse(file.textSync());
  } catch {
    return null;
  }
}

export function loadNotes(name: string): MeetingNotes | null {
  try {
    return parseNotes(readJson(name));
  } catch {
    return null;
  }
}

export function saveNotes(name: string, notes: MeetingNotes): void {
  write(name, notes);
}

export function deleteNotes(name: string): void {
  const file = new File(directory(), `${name}.json`);
  if (file.exists) file.delete();
}

export function loadPending(): PendingNotes {
  recoverPartials(directory());
  const saved = (readJson(pendingName) as Record<string, string | PendingNotes[string]> | null) ?? {};
  return Object.fromEntries(Object.entries(saved).map(([name, job]) => [name, typeof job === "string" ? { jobId: job, engine: null } : job]));
}

export function savePending(pending: PendingNotes): void {
  write(pendingName, pending);
}

const startedName = "started";

export function saveStarted(jobId: string): void {
  write(startedName, jobId);
}

export const loadStarted = () => readJson(startedName);

export const clearStarted = () => deleteNotes(startedName);
