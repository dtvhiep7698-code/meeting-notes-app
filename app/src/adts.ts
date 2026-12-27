import type { ByteSource } from "./byteSource.ts";

const sampleRates = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];
const headerLength = 7;
const samplesPerBlock = 1024;
const chunkSize = 256 * 1024;

export type AdtsReport = {
  durationMs: number;
  frameCount: number;
  sampleRate: number | null;
  skippedBytes: number;
  incompleteTailBytes: number;
};

type Frame = { length: number; sampleRate: number; blocks: number };

function parseFrame(bytes: Uint8Array, at: number): Frame | null {
  if (bytes[at] !== 0xff || (bytes[at + 1] & 0xf6) !== 0xf0) return null;
  const sampleRate = sampleRates[(bytes[at + 2] >> 2) & 0x0f];
  const length = ((bytes[at + 3] & 0x03) << 11) | (bytes[at + 4] << 3) | (bytes[at + 5] >> 5);
  if (sampleRate === undefined || length < headerLength) return null;
  return { length, sampleRate, blocks: (bytes[at + 6] & 0x03) + 1 };
}

export function inspectAdts(
  source: ByteSource,
  onFrame?: (offset: number, startMs: number) => void,
): AdtsReport {
  let position = 0;
  let chunkStart = 0;
  let chunk = new Uint8Array(0);
  let frameCount = 0;
  let skippedBytes = 0;
  let durationMs = 0;
  let sampleRate: number | null = null;

  while (source.size - position >= headerLength) {
    if (position + headerLength > chunkStart + chunk.length) {
      chunkStart = position;
      chunk = Uint8Array.from(source.read(position, Math.min(chunkSize, source.size - position)));
      if (chunk.length < headerLength) break;
    }
    const frame = parseFrame(chunk, position - chunkStart);
    if (!frame) {
      position += 1;
      skippedBytes += 1;
      continue;
    }
    if (position + frame.length > source.size) break;
    sampleRate ??= frame.sampleRate;
    onFrame?.(position, durationMs);
    durationMs += (frame.blocks * samplesPerBlock * 1000) / frame.sampleRate;
    frameCount += 1;
    position += frame.length;
  }

  return {
    durationMs: Math.round(durationMs),
    frameCount,
    sampleRate,
    skippedBytes,
    incompleteTailBytes: source.size - position,
  };
}
