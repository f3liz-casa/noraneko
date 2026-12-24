// SPDX-License-Identifier: MPL-2.0
// 三つそろったか(modules/SameAnswers.sys.mts、docs/decisions/0022)。
// Firefox が覚えているものを本当に数えられるかは、headless(same-answer.js)が見る。
import { test } from "node:test";
import assert from "node:assert/strict";
import { agreed } from "../modules/SameAnswers.sys.mts";

const at = (value: number, ...sites: string[]) => sites.map((site) => ({ site, value }));

test("三つのサイトで同じなら、その答え", () => {
  assert.equal(agreed(at(1.2, "a", "b")), null);
  assert.deepEqual(agreed(at(1.2, "c", "a", "b")), { value: 1.2, sites: ["a", "b", "c"] });
});

test("同じサイトは、何度でも一つ", () => {
  assert.equal(agreed(at(1.2, "a", "a", "b", "b")), null);
});

test("割れているあいだは、言わない。半分より多くなったら言う", () => {
  assert.equal(agreed([...at(1.2, "a", "b", "c"), ...at(0.9, "d", "e", "f")]), null);
  assert.equal(agreed([...at(1.2, "a", "b", "c", "x"), ...at(0.9, "d", "e", "f")])?.value, 1.2);
});

test("名前の分からない別の答えも、数に入れる", () => {
  assert.equal(agreed(at(2, "a", "b", "c"), 3), null);
  assert.equal(agreed(at(2, "a", "b", "c"), 2)?.value, 2);
});

test("何も無ければ、何も言わない", () => assert.equal(agreed([]), null));
