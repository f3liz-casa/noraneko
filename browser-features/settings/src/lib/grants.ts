// SPDX-License-Identifier: MPL-2.0
// 「入れると、何が変わるか」を、その drop が宣言した分だけ言う。
//
// 前は殻の語彙ぜんぶ(七つ)を並べていた。でも殻の表(noraneko-registry の abi/v1.json)はもう
// 十いくつあって、しかも一つの drop が使うのはその二つか三つ。全部を並べると「こんなに許すのか」と
// 読めてしまうし、実際に宣言した行がどれかは分からない。
//
// registry の build が、宣言した行を actor.json に書いている(inspect.sys.mts が grants と stamp に読む)。
//
//   - 日本語の画面: その行をそのまま出す(abi の表から build が書いた、いちばん正確な字)
//   - ほかの言葉:   こちらの表(drops.can.<name>)に、宣言した名前を差し込む。名前が分からなければ
//                   日本語の行を出して、「日本語だけ」と添える
//
// どの行も **意味を弱めない**。言い回しを替えるのは、この画面の言葉に合わせるためだけ。

import type { DropInspection } from "./privileged.ts";
import { lang, t } from "@nora/shared/nora-ui/i18n/mod.ts";
import { keyLabel } from "./areas.ts";

export { areasOf, keyLabel, stamped, type Areas } from "./areas.ts";

export interface Line {
  name: string;
  text: string;
  /** 画面の言葉で出せず、日本語のまま出した */
  ja: boolean;
}

const isJa = () => lang.startsWith("ja");
const has = (key: string) => t(key) !== key;

/** restore-last-tab → restore last tab(英語の画面で、表に無い名前を読めるように) */
const human = (id: string) => id.replace(/[-_]+/g, " ");

function names(name: string, value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const xs = value.map(String);
  if (name === "keys") return xs.map(keyLabel);
  if (name === "commands" || name === "browser_pages" || name === "menu") {
    return xs.map((x) => (has(`drops.name.${name}.${x}`) ? t(`drops.name.${name}.${x}`) : human(x)));
  }
  return xs;
}

/** 一つの宣言を、この画面の言葉で */
function local(name: string, ja: string, raw: Record<string, unknown> | null): Line {
  if (isJa()) return { name, text: ja, ja: false };
  const value = raw?.[name];
  if (raw && value !== undefined) {
    if (typeof value === "string" && has(`drops.can.${name}_${value}`)) {
      return { name, text: t(`drops.can.${name}_${value}`), ja: false };
    }
    if (value === true && has(`drops.can.${name}`)) return { name, text: t(`drops.can.${name}`), ja: false };
    const ns = names(name, value);
    if (ns.length && has(`drops.can.${name}`)) return { name, text: t(`drops.can.${name}`, { names: ns.join(", ") }), ja: false };
  }
  return { name, text: ja, ja: true };
}

/** 宣言した行。宣言を読めない古い xpi なら null(画面は前の言いかたに戻る) */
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
  return out;
}
