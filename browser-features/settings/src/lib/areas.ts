// SPDX-License-Identifier: MPL-2.0
// 宣言から読める、言葉の表に触らないところ(窓の絵に灯す場所・キーの書きかた・組んだ側の印)。
// lib/grants.ts から使う。node の試験で動く。

import type { DropInspection } from "./privileged.ts";

/** Accel+Alt+Z → Ctrl+Alt+Z(Mac なら ⌘)。「Accel」は人の言葉ではない */
export function keyLabel(k: string): string {
  const mac = typeof navigator !== "undefined" && /Mac/.test(navigator.platform);
  return k.replace(/\bAccel\b/g, mac ? "⌘" : "Ctrl").replace(/\+/g, mac ? "" : "+");
}

/**
 * どこまで約束できるか。
 *
 *   sealed   配ってくれる所の署名が通り、組んだ側の印(または sandbox の形)がある。宣言した行が天井だと言える
 *   claimed  印や形はあるが、署名が確かめられない。印も殻も xpi の中にあるので、だれでも書ける ──
 *            天井の約束はしない。「作った側はこう書いている。何でもできると思って読む」
 *   open     自分の JS を窓の中で動かす。書いてあること全部ができる
 *
 * 印(actor.json の sandbox)を守らせるのは、build が着せた殻そのもの。殻も同じ xpi に入っているので、
 * 署名が通らなければ、殻が本物かどうかも分からない。
 */
export type Bound = "sealed" | "claimed" | "open";

export function boundOf(seen: DropInspection, sandboxShape: boolean): Bound {
  const signed = seen.attestations.length > 0 && seen.attestations.every((a) => a.ok);
  const shaped = stamped(seen) || sandboxShape;
  if (!shaped) return "open";
  return signed ? "sealed" : "claimed";
}

/** 組んだ側が「宣言した以外のことはできない」と印を押したか(全部の entry に)。**署名とは別**: 約束に使うのは boundOf */
export const stamped = (seen: DropInspection): boolean =>
  (seen.entries ?? []).length > 0 && seen.entries.every((e) => !!e.stamp);

/** 窓の絵に灯すところ。宣言と、どの頁で動くか(matches)から描く、だいたいの場所 */
export interface Areas {
  window: boolean;
  tabs: boolean;
  menu: boolean;
  side: boolean;
  page: "web" | "newtab" | null;
  settings: boolean;
  looks: boolean;
  keys: string[];
}

export function areasOf(seen: DropInspection): Areas {
  const entries = seen.entries ?? [];
  const raw: Record<string, unknown> = Object.assign({}, ...entries.map((e) => e.stamp?.permissions ?? {}));
  const named = new Set(entries.flatMap((e) => (e.grants ?? []).map((g) => g.name)));
  const on = (n: string) => named.has(n) || (raw[n] !== undefined && raw[n] !== false);
  const matches = entries.flatMap((e) => e.matches);
  const menus = Array.isArray(raw.menu) ? raw.menu.map(String) : [];
  return {
    window: entries.some((e) => e.chrome),
    tabs: on("tabs") || on("tab_marks") || on("tab_values") || menus.includes("tabContextMenu"),
    menu: on("menu"),
    side: on("web_frame") || entries.some((e) => e.webFrame),
    page: matches.some((m) => /newtab/.test(m))
      ? "newtab"
      : matches.some((m) => /^(\*|https?):\/\//.test(m)) ? "web" : null,
    settings: matches.some((m) => m.startsWith("chrome://noraneko-settings")),
    looks: on("chrome_style"),
    keys: Array.isArray(raw.keys) ? raw.keys.map((k) => keyLabel(String(k))) : [],
  };
}
