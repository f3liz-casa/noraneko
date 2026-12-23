// SPDX-License-Identifier: MPL-2.0
// npm run test:newtab
import { test } from "node:test";
import assert from "node:assert/strict";
import { continuing, ms, SHOWN_MAX } from "../src/recent.ts";

const T = 1_798_000_000_000; // 2026-12 ごろ(ms)
const closed = (id: number, url: string, date: number) => ({ id, from: null, url, title: url, date });

test("閉じたタブと最近見たものを、新しい順の一本に", () => {
  const rows = continuing([closed(1, "https://a/", T - 5)], [{ url: "https://b/", date: T }, { url: "https://c/", date: T - 9 }]);
  assert.deepEqual(rows.map((r) => r.url), ["https://b/", "https://a/", "https://c/"]);
});

test("同じページは一行。途中から戻れるほうを残し、絵は借りる", () => {
  const rows = continuing([closed(2, "https://a/", T - 1), closed(1, "https://a/", T - 5)], [{ url: "https://a/", date: T, favicon: "data:image/png,x" }]);
  assert.equal(rows.length, 1);
  assert.deepEqual(rows[0].closed, { id: 2, from: null });
  assert.equal(rows[0].favicon, "data:image/png,x");
});

test("時刻は microseconds でも ms でも同じ", () => {
  assert.equal(ms(T * 1000), T);
  assert.equal(ms(T), T);
  assert.equal(ms(undefined), 0);
});

test("並べるのは八つまで", () => {
  assert.equal(continuing(Array.from({ length: 20 }, (_, i) => closed(i, `https://s/${i}`, T - i)), []).length, SHOWN_MAX);
});
