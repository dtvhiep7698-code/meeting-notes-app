import assert from "node:assert/strict";
import { test } from "node:test";
import { pickSpokenLanguage } from "./spokenLanguage.ts";

const english = { text: "So we have basically two options.", vietnamese: "SEART THÌ ỜM SAOY HAP BANCITY TUAT OFING" };
const vietnamese = { text: "Kilam up withan qui can", vietnamese: "CỐ Ý LÀM TRÁI CÁC QUY ĐỊNH CỦA NHÀ NƯỚC" };
const shortEnglish = { text: "Yeah.", vietnamese: "Ừ" };
const shortVietnamese = { text: "Oh.", vietnamese: "ĐÚNG RỒI" };

const pick = (...segments: { text: string; vietnamese?: string }[]) => {
  const { language, segments: picked } = pickSpokenLanguage({ language: "en", segments });
  return [language, ...picked.map(({ text }) => text)];
};

test("keeps English speech and writes Vietnamese speech as sentences", () => {
  assert.deepEqual(pick(english, english), ["en", english.text, english.text]);
  assert.deepEqual(pick(vietnamese), ["vi", "Cố ý làm trái các quy định của nhà nước"]);
});

test("switches language inside one recording", () => {
  assert.deepEqual(pick(english, vietnamese, english), ["en", english.text, "Cố ý làm trái các quy định của nhà nước", english.text]);
});

test("gives short segments the language around them", () => {
  assert.deepEqual(pick(shortEnglish, english, shortEnglish), ["en", "Yeah.", english.text, "Yeah."]);
  assert.deepEqual(pick(shortVietnamese, vietnamese, shortVietnamese), ["vi", "Đúng rồi", "Cố ý làm trái các quy định của nhà nước", "Đúng rồi"]);
  assert.deepEqual(pick(shortVietnamese), ["vi", "Đúng rồi"]);
});

test("drops segments without words in the chosen language", () => {
  assert.deepEqual(pick({ text: "", vietnamese: "Ừ" }, english), ["en", english.text]);
  assert.deepEqual(pick({ text: "Oh.", vietnamese: "" }, vietnamese), ["vi", "Cố ý làm trái các quy định của nhà nước"]);
  assert.deepEqual(pick({ text: "", vietnamese: "" }), ["en"]);
});

test("leaves transcripts from the English-only edition alone", () => {
  const transcript = { language: "en", segments: [{ text: "Hello." }] };
  assert.equal(pickSpokenLanguage(transcript), transcript);
  assert.deepEqual(pick(), ["en"]);
});

test("does not leak the second transcript into the saved file", () => {
  assert.equal("vietnamese" in pickSpokenLanguage({ language: "en", segments: [english] }).segments[0], false);
});
