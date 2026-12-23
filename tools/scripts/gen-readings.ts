// SPDX-License-Identifier: MPL-2.0
// 設定をひらがなでも探せるように、漢字の言葉の読みを表にする(docs/decisions/0020)。
//
//   NORANEKO_LANG=ja npm run feles-build -- prepare stage   # 日本語の本体が要る
//   npm run readings:gen                                    # 書き直す
//
// 読むのは Sudachi(f3liz-casa/sudachi.rs の wasm)。辞書(core)は 75MB あるので、建てる人の手もとにだけ置き、
// 頁には、出てきた言葉の読みだけを入れる。
// 読む字: Firefox の設定とメニューの訳(preferences.xhtml が読む ftl と menubar)と、noraneko の設定の字。

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { initSync, loadDictionary, tokenize } from "@f3liz/sudachi-wasm";
import { createRequire } from "node:module";

const ROOT = join(import.meta.dirname, "../..");
const OUT = join(ROOT, "browser-features/settings/src/find/readings.ja.json");
const BIN = join(ROOT, "_dist/bin/noraneko");
const DICT = {
  url: "https://github.com/f3liz-casa/sudachi.rs/releases/download/v0.1.8/system_core.xdic",
  sha256: "038de05eb736ac2aeb612b35fc0d3d21160bc0b63dcccf39d9af85f530471a12",
  file: join(ROOT, "_dist/dict/system_core-0.1.8.xdic"),
};

async function dictionary(): Promise<Uint8Array> {
  if (!existsSync(DICT.file)) {
    console.log(`辞書を落とす: ${DICT.url}`);
    const r = await fetch(DICT.url);
    if (!r.ok) throw new Error(`辞書を落とせなかった: ${r.status}`);
    mkdirSync(dirname(DICT.file), { recursive: true });
    writeFileSync(DICT.file, new Uint8Array(await r.arrayBuffer()));
  }
  const bytes = readFileSync(DICT.file);
  const got = createHash("sha256").update(bytes).digest("hex");
  if (got !== DICT.sha256) throw new Error(`辞書の sha256 が違う: ${got}(${DICT.file})`);
  return new Uint8Array(bytes);
}

/** ftl の訳だけを取り出す({ $名前 } と <タグ> と注釈は除く) */
function valuesOf(ftl: string): string[] {
  return ftl.split("\n")
    .filter((line) => !line.startsWith("#"))
    .map((line) => line.replace(/^\s*\.?[\w-]+\s*=\s*/, "").replace(/^\s*\*?\[[^\]]*\]/, "").replace(/\{[^}]*\}|<[^>]*>/g, " ").trim())
    .filter(Boolean);
}

function firefoxTexts(): string[] {
  const at = [join(BIN, "browser/localization/ja"), join(BIN, "localization/ja")];
  if (!existsSync(at[0])) throw new Error("日本語の本体が無い。先に NORANEKO_LANG=ja npm run feles-build -- prepare stage");
  const xhtml = readFileSync(join(BIN, "browser/chrome/browser/content/browser/preferences/preferences.xhtml"), "utf8");
  const ftl = [...xhtml.matchAll(/rel="localization"\s+href="([^"]+)"/g)].map((m) => m[1]);
  if (ftl.length < 5) throw new Error("preferences.xhtml から ftl の名前を取れなかった");
  return [...ftl, "browser/menubar.ftl"].flatMap((name) => {
    const file = at.map((d) => join(d, name)).find(existsSync);
    return file ? valuesOf(readFileSync(file, "utf8")) : [];
  });
}

const stringsIn = (o: unknown): string[] => (typeof o === "string" ? [o] : Object.values(o as object).flatMap(stringsIn));
const pages = JSON.parse(readFileSync(join(ROOT, "i18n/ja-JP/pages.json"), "utf8"));

const wasm = createRequire(import.meta.url).resolve("@f3liz/sudachi-wasm").replace(/\.js$/, "_bg.wasm");
initSync({ module: readFileSync(wasm) });
const dict = loadDictionary(await dictionary());

const kanji = /\p{Script=Han}/u;
const hiragana = (s: string) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
const count = new Map<string, Map<string, number>>();
const add = (word: string, reading: string) => {
  if (!kanji.test(word) || !/^[ァ-ヶー]+$/.test(reading)) return;
  const seen = count.get(word) ?? new Map<string, number>();
  seen.set(hiragana(reading), (seen.get(hiragana(reading)) ?? 0) + 1);
  count.set(word, seen);
};

interface Token { surface: string; reading: string; at: number; end: number }
function read(text: string, mode: 0 | 2): Token[] {
  let at = 0;
  return tokenize(dict, text, mode).map((t) => {
    const { surface, reading } = t as { surface: string; reading: string };
    return { surface, reading, at, end: (at += surface.length) };
  });
}

// sudachi.rs 0.1.8 の .xdic は、記録が 64KB の切れ目をまたぐ言葉(core で 1,407 語)で落ちる。その言葉はここに書く
const BY_HAND: Record<string, string> = { 書体: "ショタイ" };
const failed = new Set<string>();

function learn(text: string) {
  try {
    // 短い単位で。「保存先」は 保存 と 先
    const short = read(text, 0);
    for (const t of short) add(t.surface, t.reading);
    // つなげて読むと変わるものは、つなげたまま(都道府県、お気に入り)
    for (const t of read(text, 2)) {
      if (t.reading !== short.filter((s) => s.at >= t.at && s.end <= t.end).map((s) => s.reading).join("")) add(t.surface, t.reading);
    }
  } catch {
    const parts = text.split(/\s+/);
    if (parts.length > 1) parts.forEach(learn);
    else if (BY_HAND[text]) add(text, BY_HAND[text]);
    else failed.add(text);
  }
}
[...firefoxTexts(), ...stringsIn(pages.settings), ...stringsIn(pages.drops.title)].forEach(learn);
if (failed.size) console.warn(`読めなかった字(BY_HAND に足す): ${[...failed].join(" / ")}`);

const table = Object.fromEntries(
  [...count].sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([word, seen]) => [word, [...seen].sort((a, b) => b[1] - a[1]).map(([r]) => r).join("|")]),
);
writeFileSync(OUT, `${JSON.stringify(table, null, 1)}\n`);
console.log(`${Object.keys(table).length} 語(${OUT})`);
