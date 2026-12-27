import assert from "node:assert/strict";
import test from "node:test";
import { inspectMp4 } from "./mp4.ts";
import { concat, sourceOf } from "./testSource.ts";

function box(type: string, body: Uint8Array): Uint8Array {
  const header = Buffer.alloc(8);
  header.writeUInt32BE(body.length + 8);
  header.write(type, 4, "latin1");
  return concat(header, body);
}

function mvhd(version: 0 | 1): Uint8Array {
  const body = Buffer.alloc(120);
  body[0] = version;
  body.writeUInt32BE(1000, version === 1 ? 20 : 12);
  if (version === 1) body.writeBigUInt64BE(90_000n, 24);
  else body.writeUInt32BE(90_000, 16);
  return box("mvhd", body);
}

const start = concat(box("ftyp", new Uint8Array(16)), box("mdat", new Uint8Array(4000)));

for (const version of [0, 1] as const) {
  test(`reads duration from mvhd version ${version}`, () => {
    assert.deepEqual(inspectMp4(sourceOf(concat(start, box("moov", mvhd(version))))), { hasIndex: true, durationMs: 90_000 });
  });
}

test("detects a missing index", () => {
  assert.equal(inspectMp4(sourceOf(start)).hasIndex, false);
  assert.equal(inspectMp4(sourceOf(start.subarray(0, 2000))).hasIndex, false);
  assert.equal(inspectMp4(sourceOf(new Uint8Array(0))).hasIndex, false);
});

test("detects an index cut in the middle", () => {
  const file = concat(start, box("moov", mvhd(0)));
  assert.equal(inspectMp4(sourceOf(file.subarray(0, file.length - 20))).hasIndex, false);
});
