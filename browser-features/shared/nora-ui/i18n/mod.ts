// SPDX-License-Identifier: MPL-2.0
/// <reference types="vite/client" />
// ページの言葉。i18n/<言葉>/pages.json を束ねるときに読み込み、人の望む言葉で引く。
//
//   import { t, lang } from "@nora/shared/nora-ui/i18n/mod.ts";
//   t("settings.chapter.first.title")
//
// 言葉の決め方: Gecko の requestedLocales(intl.locale.requested)→ アプリの言葉 → navigator.languages。
// 関西弁で見たいときは intl.locale.requested を "ja-JP-x-kansai,ja" にする。

import { chainFor, flatten, makeT, parseFallback, type Table } from "./core.ts";

declare const Services: any;

const files = import.meta.glob("../../../../i18n/*/pages.json", { eager: true, import: "default" });
const metas = import.meta.glob("../../../../i18n/*/_meta.toml", { eager: true, query: "?raw", import: "default" });

const nameOf = (path: string) => path.split("/").at(-2)!;

const tables: Record<string, Table> = {};
for (const [path, json] of Object.entries(files)) tables[nameOf(path)] = flatten(json);
const fallbacks: Record<string, string[]> = {};
for (const [path, raw] of Object.entries(metas)) fallbacks[nameOf(path)] = parseFallback(String(raw));

function wanted(): string[] {
  const out: string[] = [];
  try {
    if (typeof Services !== "undefined") {
      out.push(...(Services.locale.requestedLocales ?? []), ...(Services.locale.appLocalesAsBCP47 ?? []));
    }
  } catch {
    // 特権の無い頁(新しいタブ)では Services が無い
  }
  if (typeof navigator !== "undefined") out.push(...(navigator.languages ?? [navigator.language]));
  return out;
}

export let chain = chainFor(wanted(), tables, fallbacks);
/** いま使っている言葉(表にあるもののうち、いちばん望まれたもの) */
export let lang = chain[0] ?? "en-US";
let lookup = makeT(chain, tables);
export const t = (key: string, vars?: Record<string, string | number>): string => lookup(key, vars);

/**
 * 望む言葉を外から渡す。特権の無い頁(新しいタブ)は Gecko の言葉を読めないので、
 * actor が渡してきた requestedLocales でここを呼ぶ。次に描くときから効く
 */
export function setWanted(list: readonly string[]): void {
  chain = chainFor([...list, ...wanted()], tables, fallbacks);
  lang = chain[0] ?? "en-US";
  lookup = makeT(chain, tables);
  applyLang();
}

/** <html lang> を合わせる(字間などの :lang() が効くように) */
export function applyLang(): void {
  document.documentElement.lang = lang.replace(/-x-.*/, "");
}
