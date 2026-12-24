// SPDX-License-Identifier: MPL-2.0
// node --test browser-features/settings/test/firefox_test.ts
// Firefox の設定を読むときに、about:preferences 自身から名前を取る部分(src/firefox/host.ts)。
// 本物の 162 の preferences.xhtml / preferences.js と同じ書き方の切れ端で確かめる。
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { configModulesFrom, headed, pickRows, readHead, untitled } from "../src/firefox/host.ts";
import { DRAWN, HIDDEN } from "../src/firefox/groups.ts";
import { type Card, chapterOf, CHAPTERS, DOORS, doorsOf, MOVED, ownOf, partsOf, PLACED, TAKEN, TOPICS } from "../src/chapters.ts";
import { OWN_PREFS } from "../src/lib/prefs.ts";
import { withoutRows } from "../../webext-actors/about-preferences/unsent.ts";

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
  assert.deepEqual(cards.flatMap(doorsOf).sort(), Object.keys(DOORS).sort(), "入口は、どれも一つずつ");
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

test("章の中は話題でまとまり、話題の順は、どの章でも同じ", () => {
  const order = Object.keys(TOPICS);
  for (const c of CHAPTERS) {
    const at = c.cards.map((k) => order.indexOf(k.topic));
    assert.deepEqual(at, at.toSorted((a, b) => a - b), c.id);
  }
});

test("章と、題を付けた一枚と、noraneko の行に、どの言葉でも字がある", () => {
  for (const lang of ["ja-JP", "en-US"]) {
    const { settings } = JSON.parse(readFileSync(join(import.meta.dirname, "../../../i18n", lang, "pages.json"), "utf8"));
    for (const c of CHAPTERS) assert.ok(settings.chapter[c.id]?.title && settings.chapter[c.id].hint, `${lang} ${c.id}`);
    assert.deepEqual(Object.keys(settings.card).sort(), cards.filter((c) => c.titled).map((c) => c.id).sort(), lang);
    for (const c of CHAPTERS) for (const id of c.faces) {
      assert.ok(c.cards.some((k) => k.id === id) && (settings.card[id] ?? settings.plain[id]?.label), `${lang} ${c.id}: 扉に出せない ${id}`);
    }
    for (const id of Object.keys(settings.plain)) assert.ok(cards.some((c) => !c.titled && c.id === id), `${lang}: 替える相手が無い ${id}`);
    for (const id of Object.keys(settings.hint)) assert.ok(cards.some((c) => c.titled && c.id === id), `${lang}: 添える相手が無い ${id}`);
    for (const id of Object.keys(DOORS)) assert.ok(settings.door[id]?.label && settings.door[id].desc, `${lang} ${id}`);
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

test("送らない行は外し、中の行は一段上に残す", () => {
  const box = { id: "box", items: [{ id: "send", items: [{ id: "tips" }, { id: "study", items: [{ id: "link" }] }] }, { id: "ping" }, { id: "rollout" }] };
  assert.deepEqual(pickRows({ items: [box] }, undefined, [], [], ["send", "ping"]), {
    items: [{ id: "box", items: [{ id: "tips" }, { id: "study", items: [{ id: "link" }] }, { id: "rollout" }] }],
  });
  assert.equal(box.items.length, 3, "Firefox の定義には触らない");
  // Firefox の側の設定画面でも、同じ形になる
  assert.deepEqual(withoutRows({ items: [box] }, ["send", "ping"]), pickRows({ items: [box] }, undefined, [], [], ["send", "ping"]));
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

test("題だけを替える。絵もそろえる。行と「詳細情報」は、Firefox のまま", () => {
  const items = [{ id: "a" }];
  const own = { l10nId: "head", iconSrc: "old", supportPage: "help", controlAttrs: { x: 1 }, items };
  assert.deepEqual(headed(own, { icon: "i" }), { ...own, iconSrc: "i" });
  const text = { label: "題", desc: "説明" };
  assert.deepEqual(headed(own, { icon: "i", text }), { iconSrc: "i", supportPage: "help", controlAttrs: { x: 1, ".label": "題", ".description": "説明" }, items });
  const inner = { items: [{ id: "f", headingLevel: 2, l10nId: "head", items }, { id: "b" }] };
  assert.deepEqual(headed(inner, { icon: "i", text }).items, [{ id: "f", headingLevel: 2, iconSrc: "i", items, controlAttrs: { ".label": "題", ".description": "説明" } }, { id: "b" }]);
  assert.equal(inner.items[0].l10nId, "head", "Firefox の定義には触らない");
});
