// SPDX-License-Identifier: MPL-2.0
//
// 内蔵の actor(about-preferences、newtab、settings-bridge)を、drop と同じ道具(noraneko の kit/)で組む。
// Drops 設計案の段階 5(docs/decisions/0007)。
//
// registry の scripts/build.rb と同じ並べかた: _stage/ に kit/webext-actors と、ここの <name>/actor.ts を
// 並べて kit の build.ts を走らせ、出てきた _dist/ をここに戻す。drop.json は置かない(= 内蔵)ので、
// kit は resource://noraneko-builtin/<name>/ を指す actor と builtins.json / jar.mn を書く。
// _shared/ と tsconfig.json は kit への symlink(編集で型が引けるように。中身は kit のもの)。
import * as path from "@std/path";
import { copySync, emptyDirSync, existsSync } from "@std/fs";

const HERE = path.dirname(path.fromFileUrl(import.meta.url));
const KIT = path.join(HERE, "..", "..", "kit", "webext-actors");
const STAGE = path.join(HERE, "_stage");

// node_modules だけは残す(registry の build.rb と同じ理由: 毎回置き直すと遅い。中身は deno.lock が決める)
const nm = path.join(STAGE, "node_modules");
const parked = path.join(HERE, ".node_modules-stage");
if (existsSync(parked)) Deno.removeSync(parked, { recursive: true });
if (existsSync(nm)) Deno.renameSync(nm, parked);
emptyDirSync(STAGE);
if (existsSync(parked)) Deno.renameSync(parked, nm);

const KIT_FILES = [
  "build.ts", "_shared", "tsubakic", "tsdown.actor.config.ts", "tsdown.content.config.ts",
  "tsdown.lib.config.ts", "deno.json", "deno.lock", "tsconfig.json",
];
for (const f of KIT_FILES) copySync(path.join(KIT, f), path.join(STAGE, f));

const actors: string[] = [];
for (const e of Deno.readDirSync(HERE)) {
  if (!e.isDirectory || e.name.startsWith("_") || e.name.startsWith(".")) continue;
  if (!existsSync(path.join(HERE, e.name, "actor.ts"))) continue;
  copySync(path.join(HERE, e.name), path.join(STAGE, e.name));
  actors.push(e.name);
}
console.log(`[webext-actors] kit で組む: ${actors.sort().join(", ")}`);

const run = (args: string[]) => {
  const st = new Deno.Command(Deno.execPath(), { args, cwd: STAGE, stdout: "inherit", stderr: "inherit" }).outputSync();
  if (!st.success) Deno.exit(st.code || 1);
};
run(["install", "-q", "--frozen"]);
run(["run", "-A", "build.ts", ...Deno.args]);

for (const d of ["_dist", "_gen"]) {
  const out = path.join(HERE, d);
  if (existsSync(out)) Deno.removeSync(out, { recursive: true });
  copySync(path.join(STAGE, d), out);
}
console.log(`[webext-actors] _dist を戻した(${path.relative(Deno.cwd(), path.join(HERE, "_dist"))})`);
