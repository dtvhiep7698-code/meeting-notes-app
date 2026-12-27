import assert from "node:assert/strict";
import { test } from "node:test";
import { dictionaries, pickLanguage } from "./strings.ts";

test("Vietnamese devices get Vietnamese, every other device gets English", () => {
  assert.equal(pickLanguage("vi"), "vi");
  assert.equal(pickLanguage("vi-VN"), "vi");
  assert.equal(pickLanguage("VI_vn"), "vi");
  for (const code of ["en", "fr", "vie", "", null, undefined]) assert.equal(pickLanguage(code), "en");
});

test("English texts contain no Vietnamese letters and no text is empty", () => {
  const texts = (value: unknown): string[] =>
    typeof value === "string" ? [value] : typeof value === "function" ? [String(value(1, 2, 3, 4))] : Object.values(value as object).flatMap(texts);
  assert.equal(texts(dictionaries.en).length, texts(dictionaries.vi).length);
  for (const text of texts(dictionaries.en)) assert.doesNotMatch(text, /[^\x20-\x7e]/, text);
  for (const text of [...texts(dictionaries.en), ...texts(dictionaries.vi)]) assert.ok(text.trim());
});
