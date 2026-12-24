// SPDX-License-Identifier: MPL-2.0
// node --test browser-features/settings/test/firefox_test.ts
// Firefox の設定を読むときに、about:preferences 自身から名前を取る部分(src/firefox/host.ts)。
// 本物の 162 の preferences.xhtml / preferences.js と同じ書き方の切れ端で確かめる。
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { configModulesFrom, pickRows, readHead, untitled } from "../src/firefox/host.ts";
import { DRAWN, HIDDEN } from "../src/firefox/groups.ts";
import { type Card, chapterOf, CHAPTERS, MOVED, ownOf, partsOf, PLACED, TAKEN } from "../src/chapters.ts";
import { OWN_PREFS } from "../src/lib/prefs.ts";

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

const cards: Card[] = CHAPTERS.flatMap((c) => c.cards);
const once = (xs: string[], what: string) => assert.deepEqual(xs.filter((x, i) => xs.indexOf(x) !== i), [], `${what}が二か所にある`);

test("どの設定も、一つの場所にだけある", () => {
  once(cards.map((c) => c.id), "一枚の名前");
  once(cards.flatMap(ownOf), "noraneko の行");
  once(Object.entries(TAKEN).flatMap(([g, rows]) => rows.map((r) => `${g}.${r}`)), "Firefox の行");
  for (const id of HIDDEN) assert.ok(!PLACED.includes(id), `${id} は章にも HIDDEN にもある`);
});

test("分けた group の残りは、必ずどこかに一つだけ出る(Firefox が行を増やしても、無くならない)", () => {
  const rests = cards.flatMap(partsOf).filter((p) => !p.rows).map((p) => p.group);
  once(rests, "残り");
  assert.deepEqual(PLACED.filter((g) => !rests.includes(g)), []);
});

test("noraneko の行は、全部どこかに置いてある", () => {
  assert.deepEqual(OWN_PREFS.map((p) => p.key).sort(), cards.flatMap(ownOf).sort());
});

test("章と、題を付けた一枚と、noraneko の行に、どの言葉でも字がある", () => {
  for (const lang of ["ja-JP", "en-US"]) {
    const { settings } = JSON.parse(readFileSync(join(import.meta.dirname, "../../../i18n", lang, "pages.json"), "utf8"));
    for (const c of CHAPTERS) assert.ok(settings.chapter[c.id]?.title && settings.chapter[c.id].hint, `${lang} ${c.id}`);
    assert.deepEqual(Object.keys(settings.card).sort(), cards.filter((c) => c.titled).map((c) => c.id).sort(), lang);
    assert.deepEqual(Object.keys(settings.pref).sort(), OWN_PREFS.map((p) => p.text.split(".").at(-1)!).sort(), lang);
  }
});

test("前の節の名前で来ても、行き先がある", () => {
  for (const at of ["look", "tabs", "newtab", "search", "downloads", "lang", "privacy", "autofill", "containers", "more"]) {
    const id = MOVED[at] ?? at;
    assert.ok(CHAPTERS.some((c) => c.id === id) || chapterOf(id), at);
  }
});

test("group を行で分ける。取られた行は残りに出ず、出さない行は中にあっても出さない", () => {
  const config = { l10nId: "head", items: [{ id: "a" }, { id: "b", items: [{ id: "b1" }, { id: "secret" }] }, { id: "new" }] };
  const ids = (c: any) => c.items.map((i: any) => [i.id, ...(i.items ?? []).map((x: any) => x.id)]);
  assert.deepEqual(ids(pickRows(config, ["b"], ["b"], ["secret"])), [["b", "b1"]]);
  assert.deepEqual(ids(pickRows(config, undefined, ["b"], ["secret"])), [["a"], ["new"]]);
  assert.equal(config.items[1].items!.length, 2, "Firefox の定義には触らない");
});

test("描き直した絵は、絵だけが替わる。file も本当にある", () => {
  for (const [id, src] of Object.entries(DRAWN)) {
    const config = { items: [{ id: "picker", options: [{ id, value: "x", controlAttrs: { class: "c", imagesrc: "old" } }, { id: "other" }] }] };
    assert.deepEqual(pickRows(config, undefined, [], []).items[0].options, [{ id, value: "x", controlAttrs: { class: "c", imagesrc: src } }, { id: "other" }]);
    assert.ok(existsSync(join(import.meta.dirname, "../public", src.split("/").at(-1)!)), src);
  }
});

test("題が二重にならない", () => {
  const inner = [{ id: "a" }, { id: "b" }];
  const box = { id: "box", l10nId: "inner", control: "moz-fieldset", items: inner };
  assert.deepEqual(untitled({ l10nId: "head", headingLevel: 2, items: [box] }), { items: inner });
  assert.deepEqual(untitled({ l10nId: "head", items: [box, { id: "c" }] }), { items: [box, { id: "c" }] }, "ほかの行と並ぶなら、見出しは要る");
});
