// SPDX-License-Identifier: MPL-2.0
// chrome の形の決まり(docs/decisions/0015)。文書だけだとずれるので、試験で見張る。
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";

const FEATURES = resolve(import.meta.dirname, "../features");
const names = readdirSync(FEATURES, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
const files = (dir: string): string[] =>
  existsSync(dir) ? readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((f) => /\.tsx?$/.test(f)).map((f) => join(dir, f)) : [];
const imports = (file: string): string[] =>
  [...readFileSync(file, "utf8").matchAll(/(?:from|import)\s*\(?\s*"(\.[^"]+)"/g)].map((m) => resolve(file, "..", m[1]));

test("機能の入口は mod.ts 一つで、init(か、早いほうの init)を出す", () => {
  for (const name of names) {
    assert.match(readFileSync(join(FEATURES, name, "mod.ts"), "utf8"), /export (async )?(function|const) (init|initBeforeSessionStoreInit)\b/, name);
    assert.ok(!existsSync(join(FEATURES, name, "index.ts")), `${name}/index.ts`);
  }
});

test("ops/ は Gecko にも、ほかの層にも触らない", () => {
  for (const name of names) for (const file of files(join(FEATURES, name, "ops"))) {
    const code = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
    assert.doesNotMatch(code, /\b(Services|ChromeUtils|gBrowser|document|window)\s*[.?(]/, file);
    for (const to of imports(file)) assert.doesNotMatch(relative(join(FEATURES, name), to), /^(io|ui|state)\b/, file);
  }
});

test("ほかの機能から読んでよいのは、タブの鏡(tabbrowser/state)だけ", () => {
  for (const name of names) for (const file of files(join(FEATURES, name))) for (const to of imports(file)) {
    const [other, layer] = relative(FEATURES, to).split(sep);
    if (!names.includes(other) || other === name) continue;
    assert.equal(`${other}/${layer}`, "tabbrowser/state", `${relative(FEATURES, file)} → ${relative(FEATURES, to)}`);
  }
});
