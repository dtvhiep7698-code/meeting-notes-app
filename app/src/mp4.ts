import type { ByteSource } from "./byteSource.ts";

export type Mp4Report = { hasIndex: boolean; durationMs: number | null };

type Box = { type: string; bodyStart: number; end: number };

function viewOf(source: ByteSource, offset: number, length: number): DataView | null {
  if (offset + length > source.size) return null;
  const bytes = Uint8Array.from(source.read(offset, length));
  return bytes.length === length ? new DataView(bytes.buffer) : null;
}

function findBox(source: ByteSource, type: string, start: number, end: number): Box | null {
  let position = start;
  while (position + 8 <= end) {
    const header = viewOf(source, position, 8);
    if (!header) return null;
    const name = String.fromCharCode(header.getUint8(4), header.getUint8(5), header.getUint8(6), header.getUint8(7));
    let size = header.getUint32(0);
    let headerSize = 8;
    if (size === 1) {
      const extended = viewOf(source, position + 8, 8);
      if (!extended) return null;
      size = Number(extended.getBigUint64(0));
      headerSize = 16;
    } else if (size === 0) {
      size = end - position;
    }
    if (size < headerSize || position + size > end) return null;
    if (name === type) return { type, bodyStart: position + headerSize, end: position + size };
    position += size;
  }
  return null;
}

export function inspectMp4(source: ByteSource): Mp4Report {
  const moov = findBox(source, "moov", 0, source.size);
  if (!moov) return { hasIndex: false, durationMs: null };
  const mvhd = findBox(source, "mvhd", moov.bodyStart, moov.end);
  const version = mvhd && viewOf(source, mvhd.bodyStart, 1)?.getUint8(0);
  if (!mvhd || version === undefined || version === null) return { hasIndex: true, durationMs: null };
  const fields = viewOf(source, mvhd.bodyStart + (version === 1 ? 20 : 12), version === 1 ? 12 : 8);
  if (!fields) return { hasIndex: true, durationMs: null };
  const timescale = fields.getUint32(0);
  const duration = version === 1 ? Number(fields.getBigUint64(4)) : fields.getUint32(4);
  return { hasIndex: true, durationMs: timescale > 0 ? Math.round((duration * 1000) / timescale) : null };
}
