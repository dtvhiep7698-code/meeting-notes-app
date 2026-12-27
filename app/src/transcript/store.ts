import { Directory, File, Paths } from "expo-file-system";
import { recoverPartials, writeSafely } from "../safeFile.ts";
import { type Transcript, parseTranscript } from "./transcript.ts";

export type QueueEntry = { name: string; jobId: string; isFailed: boolean; speakerCount?: number | null };

function directory(): Directory {
  const target = new Directory(Paths.document, "Transcripts");
  if (!target.exists) target.create({ intermediates: true });
  return target;
}

function transcriptFile(name: string): File {
  return new File(directory(), `${name}.json`);
}

export function saveTranscript(name: string, transcript: Transcript): void {
  writeSafely(directory(), `${name}.json`, JSON.stringify(transcript));
}

export function loadTranscript(name: string): Transcript {
  return parseTranscript(JSON.parse(transcriptFile(name).textSync()));
}

export function deleteTranscript(name: string): void {
  const file = transcriptFile(name);
  if (file.exists) file.delete();
  clearShareFiles();
}

const queueName = "queue";

export function listTranscripts(): string[] {
  return directory()
    .list()
    .filter((entry) => entry instanceof File && entry.extension === ".json" && entry.name !== `${queueName}.json`)
    .map((entry) => entry.name.slice(0, -".json".length));
}

export function loadQueue(): QueueEntry[] {
  recoverPartials(directory());
  const file = new File(directory(), `${queueName}.json`);
  if (!file.exists) return [];
  try {
    return JSON.parse(file.textSync()) as QueueEntry[];
  } catch {
    return [];
  }
}

export function saveQueue(entries: QueueEntry[]): void {
  writeSafely(directory(), `${queueName}.json`, JSON.stringify(entries));
}

export function clearShareFiles(): void {
  const folder = new Directory(Paths.cache, "Shared");
  if (folder.exists) folder.delete();
}

function shareFile(fileName: string): File {
  clearShareFiles();
  const folder = new Directory(Paths.cache, "Shared");
  folder.create({ intermediates: true });
  return new File(folder, fileName);
}

export async function copyShareFile(uri: string, fileName: string): Promise<string> {
  const file = shareFile(fileName);
  await new File(uri).copy(file);
  return file.uri;
}

export function writeShareFile(baseName: string, text: string): string {
  const file = shareFile(`${baseName}.txt`);
  file.create();
  file.writeSync(text);
  return file.uri;
}
