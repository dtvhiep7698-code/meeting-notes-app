import { Directory, File, FileMode, Paths } from "expo-file-system";
import { inspectAdts } from "./adts.ts";
import type { ByteSource } from "./byteSource.ts";
import { inspectMp4 } from "./mp4.ts";
import type { RecordingItem } from "./recordings.ts";

export type PlaybackSource = {
  uri: string;
  fileStartMs: number;
  seekMs: number;
  durationMs: number | null;
  dispose: () => void;
};

type Layout = { key: string; durationMs: number | null; secondOffsets: number[] };

const minTailMs = 1000;
const copyChunkSize = 1024 * 1024;
let cachedLayout: Layout | null = null;
let clipCounter = 0;

function clipDirectory(): Directory {
  return new Directory(Paths.cache, "PlaybackClips");
}

function withSource<T>(item: RecordingItem, action: (source: ByteSource) => T): T {
  const handle = new File(item.uri).open(FileMode.ReadOnly);
  try {
    return action({
      size: item.size,
      read(offset, length) {
        handle.offset = offset;
        return handle.readBytesSync(length);
      },
    });
  } finally {
    handle.close();
  }
}

function layoutOf(item: RecordingItem): Layout {
  const key = `${item.uri}:${item.size}`;
  if (cachedLayout?.key === key) return cachedLayout;
  const secondOffsets: number[] = [];
  const durationMs = withSource(item, (source) => {
    if (!item.name.endsWith(".aac")) return inspectMp4(source).durationMs;
    return inspectAdts(source, (offset, startMs) => {
      if (startMs >= secondOffsets.length * 1000) secondOffsets.push(offset);
    }).durationMs;
  });
  cachedLayout = { key, durationMs, secondOffsets };
  return cachedLayout;
}

export function clearPlaybackClips(): void {
  const directory = clipDirectory();
  if (directory.exists) directory.delete();
}

function createClip(item: RecordingItem, startOffset: number): File {
  const directory = clipDirectory();
  if (!directory.exists) directory.create({ intermediates: true });
  clipCounter += 1;
  const clip = new File(directory, `clip-${clipCounter}.aac`);
  if (clip.exists) clip.delete();
  clip.create();
  const output = clip.open(FileMode.WriteOnly);
  try {
    withSource(item, (source) => {
      let offset = startOffset;
      while (offset < source.size) {
        const bytes = source.read(offset, Math.min(copyChunkSize, source.size - offset));
        if (bytes.length === 0) break;
        output.writeBytesSync(Uint8Array.from(bytes));
        offset += bytes.length;
      }
    });
  } catch (error) {
    output.close();
    clip.delete();
    throw error;
  }
  output.close();
  return clip;
}

export function openPlaybackSource(item: RecordingItem, requestedMs: number): PlaybackSource {
  const { durationMs, secondOffsets } = layoutOf(item);
  const lastStartMs = durationMs === null ? requestedMs : Math.max(0, durationMs - minTailMs);
  const startMs = Math.min(requestedMs, lastStartMs);
  const original = { uri: item.uri, durationMs, dispose: () => {} };
  if (!item.name.endsWith(".aac")) return { ...original, fileStartMs: 0, seekMs: startMs };

  const second = Math.min(Math.floor(startMs / 1000), secondOffsets.length - 1);
  if (second <= 0) return { ...original, fileStartMs: 0, seekMs: 0 };

  const clip = createClip(item, secondOffsets[second]);
  return {
    uri: clip.uri,
    fileStartMs: second * 1000,
    seekMs: 0,
    durationMs,
    dispose: () => {
      if (clip.exists) clip.delete();
    },
  };
}
