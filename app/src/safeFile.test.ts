import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

test("files are only written with writeSync, because write finishes later", () => {
  const sources = readdirSync(import.meta.dirname, { recursive: true, encoding: "utf8" }).filter((path) => /\.tsx?$/.test(path) && !path.includes(".test."));
  assert.ok(sources.length > 30);
  const offenders = sources.filter((path) => /\.write\(/.test(readFileSync(join(import.meta.dirname, path), "utf8")));
  assert.deepEqual(offenders, []);
});
