// SPDX-License-Identifier: MPL-2.0
//
// 内蔵の actor(about-preferences、newtab、settings-bridge)を、drop と同じ道具(noraneko の kit/)で組む。
// Drops 設計案の段階 5(docs/decisions/0007)。
//
// registry の scripts/build.rb と同じ並べかた: _stage/ に kit/webext-actors と、ここの <name>/actor.ts を
// 並べて kit の build.ts を走らせ、出てきた _dist/ をここに戻す。drop.json は置かない(= 内蔵)ので、
// kit は resource://noraneko-builtin/<name>/ を指す actor と builtins.json / jar.mn を書く。
// _shared/ と tsconfig.json は kit への symlink(編集で型が引けるように。中身は kit のもの)。
import * as fs from "node:fs";
import * as path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const KIT = path.join(HERE, "..", "..", "kit", "webext-actors");
const STAGE = path.join(HERE, "_stage");

// node_modules だけは残す(registry の build.rb と同じ理由: 毎回置き直すと遅い。中身は package-lock.json が決める)
const nm = path.join(STAGE, "node_modules");
const parked = path.join(HERE, ".node_modules-stage");
fs.rmSync(parked, { recursive: true, force: true });
if (fs.existsSync(nm)) fs.renameSync(nm, parked);
fs.rmSync(STAGE, { recursive: true, force: true });
fs.mkdirSync(STAGE, { recursive: true });
if (fs.existsSync(parked)) fs.renameSync(parked, nm);

const copy = (from: string, to: string) => fs.cpSync(from, to, { recursive: true, dereference: true });

const KIT_FILES = [
  "build.ts", "_shared", "tsubakic", "tsdown.actor.config.ts", "tsdown.content.config.ts",
  "tsdown.lib.config.ts", "package.json", "package-lock.json", "tsconfig.json",
];
for (const f of KIT_FILES) copy(path.join(KIT, f), path.join(STAGE, f));

const actors: string[] = [];
for (const e of fs.readdirSync(HERE, { withFileTypes: true })) {
  if (!e.isDirectory() || e.name.startsWith("_") || e.name.startsWith(".") || e.name === "node_modules") continue;
  if (!fs.existsSync(path.join(HERE, e.name, "actor.ts"))) continue;
  copy(path.join(HERE, e.name), path.join(STAGE, e.name));
  actors.push(e.name);
}
console.log(`[webext-actors] kit で組む: ${actors.sort().join(", ")}`);

const run = (cmd: string, args: string[]) => {
  const r = spawnSync(cmd, args, { cwd: STAGE, stdio: "inherit", shell: process.platform === "win32" });
  if (r.status !== 0) process.exit(r.status || 1);
};
// 前の回と同じ package-lock.json なら、入れ直さない(毎回の `npm ci` は数秒かかる)
const lock = fs.readFileSync(path.join(KIT, "package-lock.json"), "utf8");
const seen = path.join(nm, ".kit-package-lock.json");
if (!fs.existsSync(seen) || fs.readFileSync(seen, "utf8") !== lock) {
  run("npm", ["ci", "--no-audit", "--no-fund", "--ignore-scripts"]);
  fs.writeFileSync(seen, lock);
}
run(process.execPath, ["build.ts", ...process.argv.slice(2)]);

for (const d of ["_dist", "_gen"]) {
  const out = path.join(HERE, d);
  fs.rmSync(out, { recursive: true, force: true });
  copy(path.join(STAGE, d), out);
}
console.log(`[webext-actors] _dist を戻した(${path.relative(process.cwd(), path.join(HERE, "_dist")) || "_dist"})`);
