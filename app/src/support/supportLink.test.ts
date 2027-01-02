import assert from "node:assert/strict";
import { test } from "node:test";
import { isKofiPage, supportLink } from "./supportLink.ts";

test("the support link is empty or a Ko-fi page", () => {
  assert.ok(supportLink === "" || isKofiPage(supportLink));
});

test("only a page on ko-fi.com over https is accepted", () => {
  assert.ok(isKofiPage("https://ko-fi.com/red_memo1"));
  for (const link of ["", "http://ko-fi.com/a", "https://ko-fi.com/", "https://ko-fi.com.example.org/a", "https://example.org/ko-fi.com/a", "https://ko-fi.com/a?x=1"]) {
    assert.ok(!isKofiPage(link), link);
  }
});
