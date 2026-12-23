// SPDX-License-Identifier: MPL-2.0
// ページの言葉を引く、小さな辞書。束ねる道具に頼らない部分(試験はここを読む)。
//
//   tables     言葉ごとの表(i18n/<言葉>/pages.json を平らにしたもの)
//   fallbacks  i18n/<言葉>/_meta.toml の fallback-language
//   wanted     人が望む順の言葉(Gecko の requestedLocales など)
//
// 引く順は wanted の一つずつに、その fallback を足したもの。最後はいつも en-US。
// 表に無い言葉は、言語の部分(ja)が同じ表を探す。ja-JP-x-kansai → ja-JP → en-US。

export type Table = Record<string, string>;

export function chainFor(
  wanted: readonly string[],
  tables: Record<string, Table>,
  fallbacks: Record<string, readonly string[]>,
): string[] {
  const out: string[] = [];
  const push = (lng: string) => {
    if (out.includes(lng) || !tables[lng]) return;
    out.push(lng);
    for (const f of fallbacks[lng] ?? []) push(f);
  };
  for (const w of wanted) {
    if (tables[w]) {
      push(w);
      continue;
    }
    const lang = w.split("-")[0].toLowerCase();
    const near = Object.keys(tables)
      .filter((k) => k.split("-")[0].toLowerCase() === lang)
      .sort((a, b) => a.length - b.length)[0];
    if (near) push(near);
  }
  push("en-US");
  return out;
}

/** 言葉を引く。{name} は vars で埋める。どこにも無ければ key をそのまま返す(抜けが見える) */
export function makeT(chain: readonly string[], tables: Record<string, Table>) {
  return (key: string, vars?: Record<string, string | number>): string => {
    let s = key;
    for (const lng of chain) {
      const v = tables[lng]?.[key];
      if (v !== undefined) {
        s = v;
        break;
      }
    }
    return vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : s;
  };
}

/** { a: { b: "x" } } → { "a.b": "x" } */
export function flatten(obj: unknown, prefix = "", out: Table = {}): Table {
  if (obj && typeof obj === "object") {
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      const key = prefix ? `${prefix}.${k}` : k;
      if (typeof v === "string") out[key] = v;
      else flatten(v, key, out);
    }
  }
  return out;
}

/** _meta.toml の fallback-language = ["ja-JP"] だけを読む(toml の全部は要らない) */
export function parseFallback(toml: string): string[] {
  const m = toml.match(/^\s*fallback-language\s*=\s*\[([^\]]*)\]/m);
  if (!m) return [];
  return [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]);
}
