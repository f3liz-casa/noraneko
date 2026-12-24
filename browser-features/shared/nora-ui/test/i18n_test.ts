// SPDX-License-Identifier: MPL-2.0
// node --test browser-features/shared/nora-ui/test/i18n_test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { chainFor, flatten, makeT, parseFallback } from "../i18n/core.ts";

const tables = {
  "en-US": { "a": "A", "b": "B {n}" },
  "ja-JP": { "a": "あ" },
  "ja-JP-x-kansai": {},
};
const fallbacks = { "en-US": ["dev"], "ja-JP": ["en-US"], "ja-JP-x-kansai": ["ja-JP"] };

test("関西 → 日本語 → 英語の順に引く", () => {
  assert.deepEqual(chainFor(["ja-JP-x-kansai"], tables, fallbacks), ["ja-JP-x-kansai", "ja-JP", "en-US"]);
});

test("表に無い言葉は、言語の部分が同じ表へ", () => {
  assert.deepEqual(chainFor(["ja"], tables, fallbacks), ["ja-JP", "en-US"]);
  assert.deepEqual(chainFor(["fr-FR"], tables, fallbacks), ["en-US"]);
});

test("無い key はそのまま、{n} は埋める", () => {
  const t = makeT(["ja-JP", "en-US"], tables);
  assert.equal(t("a"), "あ");
  assert.equal(t("b", { n: 3 }), "B 3");
  assert.equal(t("missing.key"), "missing.key");
});

test("_meta.toml の fallback を読む", () => {
  assert.deepEqual(parseFallback('fallback-language = ["ja-JP"]\n'), ["ja-JP"]);
  assert.deepEqual(parseFallback("x = 1"), []);
});

// 本物の表: 英語にある key は日本語にもあること(関西は抜けてよい。日本語に落ちる)
test("pages.json: en-US と ja-JP の key が揃っている", () => {
  const root = join(import.meta.dirname, "../../../../i18n");
  const read = (l: string) => flatten(JSON.parse(readFileSync(join(root, l, "pages.json"), "utf8")));
  const en = read("en-US"), ja = read("ja-JP");
  assert.deepEqual(Object.keys(ja).sort(), Object.keys(en).sort());
  for (const l of readdirSync(root)) {
    const f = join(root, l, "pages.json");
    if (!existsSync(f)) continue;
    for (const k of Object.keys(read(l))) assert.ok(k in en, `${l}: ${k} は en-US に無い`);
  }
});

// 吹き出しと設定で、同じことを同じ言葉で聞く(docs/decisions/0022)。表が二つに分かれているので、ずれていないか見張る
test("同じ答えが三つそろったときの言葉は、吹き出しも設定も同じ", () => {
  const root = join(import.meta.dirname, "../../../../i18n");
  const read = (l: string, table: string) => JSON.parse(readFileSync(join(root, l, `${table}.json`), "utf8"));
  for (const l of ["en-US", "ja-JP"]) {
    const { title: _, ...page } = read(l, "pages").settings.same;
    assert.deepEqual(page, read(l, "browser-chrome").same, l);
  }
});

// 頁の source に書いた key が、en-US の表に全部あること(抜けると key がそのまま画面に出る)
test("source の t(\"…\") の key が en-US にある", () => {
  const root = join(import.meta.dirname, "../../../..");
  const en = flatten(JSON.parse(readFileSync(join(root, "i18n/en-US/pages.json"), "utf8")));
  const dirs = ["browser-features/settings/src", "browser-features/pages-newtab/src", "browser-features/pages-aboutDialog/src", "browser-features/shared/nora-ui"];
  const missing: string[] = [];
  const walk = (d: string) => {
    if (!existsSync(d)) return;
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) { if (e.name !== "test" && e.name !== "node_modules") walk(p); continue; }
      if (!/\.tsx?$/.test(e.name)) continue;
      const src = readFileSync(p, "utf8");
      for (const m of src.matchAll(/\bt\("([a-zA-Z][\w.]*)"/g)) if (!(m[1] in en)) missing.push(`${m[1]} (${e.name})`);
      // 一行の pref: text: "settings.x.y" → .label と .desc
      for (const m of src.matchAll(/\btext: "(settings\.[\w.]*)"/g)) {
        for (const k of [`${m[1]}.label`, `${m[1]}.desc`]) if (!(k in en)) missing.push(`${k} (${e.name})`);
      }
    }
  };
  for (const d of dirs) walk(join(root, d));
  assert.deepEqual(missing, []);
});
