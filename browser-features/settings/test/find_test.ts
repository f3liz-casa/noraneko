// SPDX-License-Identifier: MPL-2.0
// node --test browser-features/settings/test/find_test.ts
// 機能をさがす(src/find)の、画面にも Gecko にも触らないところ。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fold, hasKanji, units } from "../src/find/reading.ts";
import { type Doc, indexOf, piecesIn, search, settled } from "../src/find/match.ts";
import { CHAPTERS, DOORS } from "../src/chapters.ts";
import { rowsOf, textOf } from "../src/firefox/host.ts";
import { phrases } from "../../shared/nora-ui/words.ts";

const at = (...p: string[]) => join(import.meta.dirname, ...p);
const readings = JSON.parse(readFileSync(at("../src/find/readings.ja.json"), "utf8"));
const pages = (lang: string) => JSON.parse(readFileSync(at("../../../i18n", lang, "pages.json"), "utf8"));

const doc = (id: string, title: string, ...more: Doc["more"]): Doc => ({ id, title, more });
const docs = [
  doc("zoom", "既定のズーム", [8, "拡大 縮小 文字の大きさ 大きい"]),
  doc("fonts", "フォント", [8, "文字の大きさ 字体"]),
  doc("appearance", "ウェブサイトの外観", [8, "ダークモード 暗い 黒い"], [4, "システム / ライト / ダーク"]),
  doc("dns", "DNS over HTTPS", [8, "暗号化"]),
  doc("downloads", "次のフォルダーに保存する", [8, "保存先 毎回聞く"]),
  doc("media", "メディア", [8, "動画 小窓"]),
  doc("network", "プロキシー設定", [8, "会社のネットワーク"]),
  doc("density", "ウィンドウの密度"),
  doc("url", "アドレスバー内の移動"),
  doc("history", "履歴を一切記憶させない"),
  doc("lang", "日本語にする"),
  ...["タブを閉じる", "タブを使用する", "音を使用する", "画面を使用する"].map((s, i) => doc(`x${i}`, s)),
];
const index = indexOf(docs, readings);
const ids = (q: string) => search(index, q).map((h) => h.doc.id);
const cuts = (q: string) => piecesIn(index, q).map((p) => p.text);

test("書きかたの揺れをなくす", () => {
  assert.equal(fold("ウィンドウ"), fold("ウインドウ"));
  assert.equal(fold("ブラウザー"), fold("ブラウザ"));
  assert.equal(fold("ＰＤＦ"), "pdf");
  assert.equal(fold("Ctrl + Tab"), "ctrl+tab");
});

test("漢字の言葉は一つで、読みも持つ", () => {
  const [word, no] = units("文字の", readings);
  assert.deepEqual(word.forms, ["文字", "もじ"]);
  assert.deepEqual([word.at, word.end, no.at], [0, 2, 2]);
});

test("読みでも、書きかたが違っても見つかる", () => {
  assert.deepEqual(ids("もじ").sort(), ["fonts", "zoom"]);
  assert.deepEqual(ids("りれき"), ["history"]);
  assert.deepEqual(ids("ういんどう"), ["density"]);
  assert.deepEqual(ids("だーく"), ["appearance"]);
  assert.deepEqual(ids("ほぞんさき"), ["downloads"]);
});

test("文で書いても、探される側の言葉で切る", () => {
  assert.deepEqual(cuts("文字を大きくしたい"), ["文字", "大き"]);
  assert.deepEqual(cuts("毎回保存先を聞く"), ["毎回", "保存先", "聞く"]);
  assert.deepEqual(new Set(ids("文字を大きくしたい").slice(0, 2)), new Set(["zoom", "fonts"]));
});

test("語尾は落としても、言葉の途中では切らない", () => {
  assert.equal(ids("暗くしたい")[0], "appearance", "暗い。暗号化ではなく");
  assert.ok(!ids("暗くしたい").includes("dns"));
  assert.equal(ids("くろく")[0], "appearance");
  assert.deepEqual(ids("アドオン"), [], "アド(レス)には化けない");
});

test("助詞に見える字で始まっても、終わっても", () => {
  assert.equal(ids("もじ").length, 2);
  assert.deepEqual(ids("にほんご"), ["lang"]);
  assert.deepEqual(ids("どうが"), ["media"]);
  assert.ok(ids("タブを").includes("x0"));
});

test("合った所の印は、もとの字の場所", () => {
  const [hit] = search(index, "きおく");
  const [[from, to]] = hit.marks;
  assert.equal(hit.doc.title.slice(from, to), "記憶");
});

test("打っている途中の字は、待つ", () => {
  // m → も → もj → もじ → もじs → もじさ
  assert.deepEqual(["m", "も", "もj", "もじ", "もじs", "もじさ"].map(settled), ["", "", "", "もじ", "もじ", "もじさ"]);
  assert.deepEqual(["栞", "pdf", "ctrl tab", " ", "フォントa"].map(settled), ["栞", "pdf", "ctrl tab", "", "フォントa"]);
});

test("何も無ければ、無いと言う", () => {
  for (const q of ["", "  ", "ぴよぴよ", "。", "を"]) assert.deepEqual(ids(q), []);
});

test("英語でも", () => {
  const en = indexOf([doc("zoom", "Default zoom", [8, "larger text, text size"]), doc("dark", "Website appearance", [8, "dark mode, night"]), doc("font", "Fonts")], {});
  const first = (q: string) => search(en, q)[0]?.doc.id;
  assert.equal(first("dark mode"), "dark");
  assert.equal(first("how do i make the text larger"), "zoom");
  assert.equal(first("font"), "font");
});

test("noraneko が書いた字の漢字は、全部読める(だめなら npm run readings:gen)", () => {
  const strings = (o: unknown): string[] => (typeof o === "string" ? [o] : Object.values(o as object).flatMap(strings));
  const { find, drift: _drift, check: _check, ...rest } = pages("ja-JP").settings;
  const unread = [...strings(rest), ...strings(find.words)].flatMap((s) =>
    units(s, readings).filter((u) => u.forms.length === 1 && hasKanji(s.slice(u.at, u.end)) && !readings[s.slice(u.at, u.end)]).map((u) => `${s.slice(u.at, u.end)}(${s})`));
  assert.deepEqual(unread, []);
});

test("言いかえの行き先が、どれもある", () => {
  const prefs = readFileSync(at("../src/lib/prefs.ts"), "utf8");
  const headless = readFileSync(at("headless/find.js"), "utf8"); // メニューの名前は、動いている窓で確かめる
  const cards = [...CHAPTERS.flatMap((c) => c.cards.map((k) => k.id)), ...Object.keys(DOORS)];
  for (const lang of ["ja-JP", "en-US"]) {
    const lost = Object.keys(pages(lang).settings.find.words).filter((id) =>
      !cards.includes(id) && !prefs.includes(`.${id}" }`) && !headless.includes(`"${id}"`));
    assert.deepEqual(lost, [], lang);
  }
});

test("config の木を、見えている行と選べるものに分ける", () => {
  const config = {
    items: [
      { id: "group", items: [{ id: "a", l10nId: "a", options: [{ l10nId: "a1" }] }, { id: "off", l10nId: "off", items: [{ id: "inside", l10nId: "inside" }] }] },
      { id: "picker", options: [{ l10nId: "light" }, { l10nId: "dark" }] },
    ],
  };
  const { rows, options } = rowsOf(config, (id) => id !== "off");
  assert.deepEqual(rows.map((r) => [r.config.id, r.options.length]), [["group", 0], ["a", 1], ["picker", 0]]);
  assert.deepEqual(options.map((o) => o.l10nId), ["light", "dark"]);
});

test("Fluent の印と、埋まらなかった名前は見せない", () => {
  assert.deepEqual(textOf({ value: null, attributes: [{ name: "label", value: "{$quitKey} キーで<a>終了</a>" }, { name: "description", value: "説明" }] }), { label: "キーで終了", desc: "説明" });
  assert.deepEqual(textOf(null), { label: "", desc: "" });
});

test("折り返しは、まとまりの間だけ", () => {
  assert.deepEqual(phrases("キーボード移動とスクロール"), ["キーボード移動と", "スクロール"]);
  assert.deepEqual(phrases("Firefox Home"), ["Firefox Home"]);
});
