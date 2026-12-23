// SPDX-License-Identifier: MPL-2.0
// node --test browser-features/chrome/features/site-accounts/tests/accounts_test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { needsMark, NONE, samePageTab, siteAccounts } from "../ops/accounts.ts";
import { flatten } from "../../../../shared/nora-ui/i18n/core.ts";

test("使っているものと、まだのものに分ける。並びはコンテナーの並びのまま", () => {
  assert.deepEqual(siteAccounts(NONE, [1, 2, 3], new Set([3, 1])), { used: [NONE, 1, 3], others: [2] });
});

test("いまのコンテナーは、cookie が無くても使っているほうに入る", () => {
  assert.deepEqual(siteAccounts(2, [1, 2], new Set()), { used: [2], others: [NONE, 1] });
});

test("消えたコンテナーの cookie は並べない", () => {
  assert.deepEqual(siteAccounts(NONE, [1], new Set([1, 9])), { used: [NONE, 1], others: [] });
});

test("印は、コンテナー無しのタブで、ほかのコンテナーでも使っているときだけ", () => {
  assert.equal(needsMark(NONE, siteAccounts(NONE, [1, 2], new Set([2]))), true);
  assert.equal(needsMark(NONE, siteAccounts(NONE, [1, 2], new Set([NONE]))), false);
  assert.equal(needsMark(1, siteAccounts(1, [1, 2], new Set([2]))), false); // Firefox の印が出ている
});

test("同じページのタブ: コンテナーと URL が揃ったものだけ。# は見ない", () => {
  const tabs = [
    { userContextId: 1, url: "https://a.example/x" },
    { userContextId: 2, url: "https://a.example/y" },
    { userContextId: 2, url: "https://a.example/x#top" },
  ];
  assert.equal(samePageTab(tabs, 2, "https://a.example/x"), tabs[2]);
  assert.equal(samePageTab(tabs, 3, "https://a.example/x"), undefined);
});

test("site-accounts の言葉が en-US と ja-JP で揃っている", () => {
  const root = join(import.meta.dirname, "../../../../../i18n");
  const keys = (l: string) =>
    Object.keys(flatten(JSON.parse(readFileSync(join(root, l, "browser-chrome.json"), "utf8"))["site-accounts"])).sort();
  assert.ok(keys("en-US").length > 0);
  assert.deepEqual(keys("ja-JP"), keys("en-US"));
});
