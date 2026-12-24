// SPDX-License-Identifier: MPL-2.0
// 「入れると、何が変わるか」を、その drop が宣言した分だけ言う。
//
// 前は殻の語彙ぜんぶ(七つ)を並べていた。でも殻の表(noraneko-registry の abi/v1.json)はもう
// 十いくつあって、しかも一つの drop が使うのはその二つか三つ。全部を並べると「こんなに許すのか」と
// 読めてしまうし、実際に宣言した行がどれかは分からない。
//
// registry の build が、宣言した行を actor.json に書いている(inspect.sys.mts が grants と stamp に読む)。
//
//   - どの言葉の画面も、こちらの表(drops.can.<name>)の言いかたに、宣言した名前を差し込む
//     (日本語の名前は、build が abi の表で訳した字を使う)。名前が分からなければ build の日本語の行を出し、
//     日本語以外の画面では「日本語だけ」と添える
//
// どの行も **意味を弱めない**。言い回しを替えるのは、この画面の言葉に合わせるためだけ。

import type { DropInspection } from "./privileged.ts";
import { lang, t } from "@nora/shared/nora-ui/i18n/mod.ts";
import { keyLabel } from "./areas.ts";

export { areasOf, boundOf, keyLabel, stamped, type Areas, type Bound } from "./areas.ts";

export interface Line {
  name: string;
  text: string;
  /** 画面の言葉で出せず、日本語のまま出した */
  ja: boolean;
  /** あなたのことが外へ出うる・設定が変わる行。太く */
  strong?: boolean;
}

const isJa = () => lang.startsWith("ja");
const has = (key: string) => t(key) !== key;

/** restore-last-tab → restore last tab(英語の画面で、表に無い名前を読めるように) */
const human = (id: string) => id.replace(/[-_]+/g, " ");

/** 名前を並べる宣言と、段のある宣言(abi/v1.json の shape) */
const NAMED = new Set(["prefs", "keys", "commands", "browser_pages", "menu"]);
const LEVELED = new Set(["tabs"]);

/**
 * 気をつけたい順(読み手役の声、2026-12-24: 「見ているページが分かる」が、ほかの行と同じ並びで埋もれていた)。
 * 上の三つは、あなたのことが外へ出うる・あなたの設定が変わるもの。太字にする
 */
const ORDER = ["current_url", "open_url", "prefs", "tabs", "chrome_style", "web_frame", "browser_pages", "commands", "keys", "menu", "prompt", "tab_marks", "tab_values", "window_values"];
const STRONG = new Set(["current_url", "open_url", "prefs"]);
const rank = (n: string) => (ORDER.includes(n) ? ORDER.indexOf(n) : ORDER.length);

/** abi の日本語の行の「: 」より後ろ(build が表の日本語で並べた名前) */
const tailOf = (ja: string): string[] => {
  const i = ja.lastIndexOf(": ");
  return i < 0 ? [] : ja.slice(i + 2).split("、").map((x) => x.trim()).filter(Boolean);
};

function names(name: string, value: unknown, ja: string): string[] {
  const xs = Array.isArray(value) ? value.map(String) : [];
  if (name === "keys") return xs.length ? xs.map(keyLabel) : (isJa() ? tailOf(ja).map(keyLabel) : []);
  if (name === "prefs") return xs.length ? xs : (isJa() ? tailOf(ja) : []);
  // 命令・頁・menu の名前は、日本語なら build が abi の表で訳した字、ほかの言葉はこちらの表か id
  if (isJa()) return tailOf(ja);
  return xs.map((x) => (has(`drops.name.${name}.${x}`) ? t(`drops.name.${name}.${x}`) : human(x)));
}

/**
 * 一つの宣言を、この画面の言葉で。日本語の画面も、こちらの表(drops.can.*)の言いかたにする ──
 * abi の表の字(「この drop の覚書」「焦点」「命令」)は、読み手役に伝わらなかった。表の字を直すのは
 * registry への提案(docs/decisions/0025)。名前を差し込めないときだけ、build の字をそのまま出す
 */
function local(name: string, ja: string, raw: Record<string, unknown> | null): Line {
  const value = raw?.[name];
  const strong = STRONG.has(name);
  const sep = isJa() ? "、" : ", ";
  if (LEVELED.has(name)) {
    const level = typeof value === "string" ? value : ja.includes("隠す") ? "write" : ja.includes("読んで") ? "read" : "";
    if (level && has(`drops.can.${name}_${level}`)) return { name, text: t(`drops.can.${name}_${level}`), ja: false, strong: strong || level === "write" };
  } else if (NAMED.has(name)) {
    const ns = names(name, value, ja);
    if (ns.length && has(`drops.can.${name}`)) return { name, text: t(`drops.can.${name}`, { names: ns.join(sep) }), ja: false, strong };
  } else if (value !== false && has(`drops.can.${name}`)) {
    // 印のある宣言は行があるだけで true(flag)
    return { name, text: t(`drops.can.${name}`), ja: false, strong };
  }
  return { name, text: ja, ja: !isJa(), strong };
}

/** 宣言した行(気をつけたい順)。宣言を読めない古い xpi なら null(画面は前の言いかたに戻る) */
export function linesOf(seen: DropInspection): Line[] | null {
  const entries = seen.entries ?? [];
  if (!entries.length || entries.some((e) => !Array.isArray(e.grants))) return null;
  const out: Line[] = [];
  const done = new Set<string>();
  for (const e of entries) {
    const raw = e.stamp?.permissions ?? null;
    for (const g of e.grants ?? []) {
      const l = local(g.name, g.ja, raw);
      if (done.has(l.text)) continue;
      done.add(l.text);
      out.push(l);
    }
  }
  return out.sort((x, y) => rank(x.name) - rank(y.name));
}
