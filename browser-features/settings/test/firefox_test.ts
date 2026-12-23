// SPDX-License-Identifier: MPL-2.0
// node --test browser-features/settings/test/firefox_test.ts
// Firefox の設定を読むときに、about:preferences 自身から名前を取る部分(src/firefox/host.ts)。
// 本物の 162 の preferences.xhtml / preferences.js と同じ書き方の切れ端で確かめる。
import { test } from "node:test";
import assert from "node:assert/strict";
import { configModulesFrom, readHead } from "../src/firefox/host.ts";
import { HIDDEN, PLACED, SECTIONS } from "../src/firefox/groups.ts";

const XHTML = `
  <link rel="stylesheet" href="chrome://global/skin/in-content/common.css" />
  <link rel="stylesheet" href="chrome://browser/content/preferences/widgets/setting-group.css" />
  <link rel="localization" href="branding/brand.ftl"/>
  <link rel="localization" href="browser/preferences/preferences.ftl"/>
  <script src="chrome://browser/content/preferences/preferences.js"/>
  <script type="module" src="chrome://browser/content/preferences/widgets/setting-group.mjs"></script>
  <script type="module" src="chrome://browser/content/preferences/widgets/setting-control.mjs"></script>
  <script type="module" src="chrome://browser/content/preferences/widgets/nav-notice.mjs"></script>
  <link
    rel="localization"
    href="browser/search.ftl"
  />`;

test("preferences.xhtml から ftl・部品・部品の css を取る(頁全体の css は取らない)", () => {
  const h = readHead(XHTML);
  assert.deepEqual(h.ftl, ["branding/brand.ftl", "browser/preferences/preferences.ftl", "browser/search.ftl"]);
  assert.deepEqual(h.css, ["chrome://browser/content/preferences/widgets/setting-group.css"]);
  assert.deepEqual(h.widgets, [
    "chrome://browser/content/preferences/widgets/setting-group.mjs",
    "chrome://browser/content/preferences/widgets/setting-control.mjs",
  ]);
});

test("preferences.js / main.js から config を取る(置き場の仕組みは除く、重ねない)", () => {
  const js = `
var SettingGroupManager = ChromeUtils.importESModule(
  "chrome://browser/content/preferences/config/SettingGroupManager.mjs",
  { global: "current" }
);
  paneGeneral: { module: "chrome://browser/content/preferences/config/tabs-browsing.mjs" },
  search: { module: "chrome://browser/content/preferences/config/search.mjs" },`;
  const main = `importIntoWindow("chrome://browser/content/preferences/config/appearance.mjs");
importIntoWindow("chrome://browser/content/preferences/config/tabs-browsing.mjs");`;
  assert.deepEqual(configModulesFrom([js, main]), [
    "chrome://browser/content/preferences/config/tabs-browsing.mjs",
    "chrome://browser/content/preferences/config/search.mjs",
    "chrome://browser/content/preferences/config/appearance.mjs",
  ]);
});

test("一つの group は一つの場所にだけ置く", () => {
  assert.equal(new Set(PLACED).size, PLACED.length);
  for (const id of HIDDEN) assert.ok(!PLACED.includes(id), `${id} は節にも HIDDEN にもある`);
  assert.equal(new Set(SECTIONS.map((s) => s.id)).size, SECTIONS.length);
});
