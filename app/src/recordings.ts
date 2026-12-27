import { Directory, File, FileMode, Paths } from "expo-file-system";
import { inspectAdts } from "./adts.ts";
import type { ByteSource } from "./byteSource.ts";
import { inspectMp4 } from "./mp4.ts";
import { type LogEvent, type LogSummary, parseLog, summarizeLog } from "./recordingLog.ts";

export type RecordingItem = { uri: string; name: string; size: number };

export type RecordingReport = {
  readable: boolean;
  audioMs: number | null;
  format:
    | { kind: "aac"; sampleRate: number; frameCount: number; skippedBytes: number; incompleteTailBytes: number }
    | { kind: "m4a"; hasIndex: boolean };
  log: LogSummary;
};

const audioExtensions = [".aac", ".m4a"];

function audioDirectory(): Directory {
  return new Directory(Paths.document, "Audio");
}

function logFile(name: string): File {
  return new File(audioDirectory(), `${name}.jsonl`);
}

export function appendLog(name: string, event: LogEvent): void {
  const directory = audioDirectory();
  if (!directory.exists) directory.create({ intermediates: true });
  const file = logFile(name);
  if (!file.exists) file.create();
  file.writeSync(`${JSON.stringify(event)}\n`, { append: true });
}

export function listRecordings(): RecordingItem[] {
  const directory = audioDirectory();
  if (!directory.exists) return [];
  return directory
    .list()
    .flatMap((entry) =>
      entry instanceof File && audioExtensions.includes(entry.extension)
        ? [{ uri: entry.uri, name: entry.name, size: entry.size }]
        : [],
    )
    .sort((a, b) => b.name.localeCompare(a.name));
}

export function deleteRecording(item: RecordingItem): void {
  const file = new File(item.uri);
  const log = logFile(item.name);
  if (file.exists) file.delete();
  if (log.exists) log.delete();
}

export function inspectRecording(item: RecordingItem): RecordingReport {
  const log = logFile(item.name);
  const summary = summarizeLog(log.exists ? parseLog(log.textSync()) : []);
  const handle = new File(item.uri).open(FileMode.ReadOnly);
  try {
    const source: ByteSource = {
      size: item.size,
      read(offset, length) {
        handle.offset = offset;
        return handle.readBytesSync(length);
      },
    };
    if (item.name.endsWith(".aac")) {
      const report = inspectAdts(source);
      return {
        readable: report.frameCount > 0,
        audioMs: report.durationMs,
        format: {
          kind: "aac",
          sampleRate: report.sampleRate ?? 0,
          frameCount: report.frameCount,
          skippedBytes: report.skippedBytes,
          incompleteTailBytes: report.incompleteTailBytes,
        },
        log: summary,
      };
    }
    const report = inspectMp4(source);
    return {
      readable: report.hasIndex,
      audioMs: report.durationMs,
      format: { kind: "m4a", hasIndex: report.hasIndex },
      log: summary,
    };
  } finally {
    handle.close();
  }
}

export function diskSpace(): { free: number; total: number } {
  return { free: Paths.availableDiskSpace, total: Paths.totalDiskSpace };
}
