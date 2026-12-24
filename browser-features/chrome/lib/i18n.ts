// SPDX-License-Identifier: MPL-2.0
// chrome の言葉。i18n/<言葉>/browser-chrome.json を、内蔵ページと同じ引きかた(nora-ui/i18n/core.ts)で引く。

import { chainFor, flatten, makeT, parseFallback, type Table } from "@nora/shared/nora-ui/i18n/core.ts";

const files = import.meta.glob("../../../i18n/*/browser-chrome.json", { eager: true, import: "default" });
const metas = import.meta.glob("../../../i18n/*/_meta.toml", { eager: true, query: "?raw", import: "default" });

const nameOf = (path: string) => path.split("/").at(-2)!;
const tables: Record<string, Table> = {};
for (const [path, json] of Object.entries(files)) tables[nameOf(path)] = flatten(json);
const fallbacks: Record<string, string[]> = {};
for (const [path, raw] of Object.entries(metas)) fallbacks[nameOf(path)] = parseFallback(String(raw));

/** 言葉を引く。望む言葉は呼ぶたびに読むので、変えたら次に描くときから効く */
export const t = (key: string, vars?: Record<string, string | number>): string => {
  const { requestedLocales, appLocalesAsBCP47 } = Services.locale;
  return makeT(chainFor([...requestedLocales, ...appLocalesAsBCP47], tables, fallbacks), tables)(key, vars);
};

/** いま画面に出ている言語の言葉を持っているか。Firefox の文に一言だけ足すとき、そこだけ英語になるのを避けたいときに */
export const knowsAppLanguage = (): boolean => {
  const lang = (tag: string) => tag.split("-")[0];
  return Object.keys(tables).some((name) => lang(name) === lang(Services.locale.appLocaleAsBCP47));
};
