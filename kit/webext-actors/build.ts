// SPDX-License-Identifier: MPL-2.0

// Codegen + bundle orchestrator for actors.
//
// For each <name>/actor.ts it generates a small xpi into _dist/<name>/, shaped
// like Firefox's own about:newtab add-on: the xpi is only a container (manifest.json
// with id/version/hidden), and the page side is a JSWindowActor pair:
//   actor.json      registration options (name, matches, events, methods)
//   parent.sys.mjs  JSWindowActorParent: receiveMessage → parent[method](...args)
//   child.sys.mjs   JSWindowActorChild: loads content.js into the page's process
//   actor.mjs       parent methods (bundled by tsdown)
//   content.js      content hook + runtime (bundled by tsdown, IIFE)
// The .sys.mjs files reference resource://noraneko-builtin/<name>/; build-drop.rb
// rewrites that to the drop's own resource alias.
//
// The actor module's top level must be pure: this script imports it under Node
// to read `meta` and the parent method names, so it must not touch Firefox
// globals (Services, ChromeUtils, window, ...) outside of method/hook bodies.

import * as fs from "node:fs";
import * as path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build as rolldown } from "rolldown";
import { depAlias as specDepAlias } from "./_shared/spec.gen.ts";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(ROOT, "_dist");
const GEN = path.join(ROOT, "_gen");

const readText = (p: string | URL): string => fs.readFileSync(p, "utf8");
/** isFile / isDirectory を値で持つ一覧(前の Deno.readDirSync と同じ形) */
const readDir = (d: string) =>
  fs.readdirSync(d, { withFileTypes: true }).map((e) => ({ name: e.name, isFile: e.isFile(), isDirectory: e.isDirectory() }));

const mode =
  process.argv.slice(2)
    .find((a) => a.startsWith("--env.MODE="))
    ?.slice("--env.MODE=".length) ?? "dev";

interface ActorMeta {
  id: string;
  version: string;
  namespace: string;
  matches: string[];
  runAt?: string;
  actor?: string;
  replaces?: string;
}

/** JSWindowActor name: meta.actor, or "Nora" + PascalCase(dir) (newtab → NoraNewtab, about-preferences → NoraAboutPreferences) */
function actorName(a: Actor): string {
  return a.meta.actor ?? "Nora" + a.dir.split(/[-_]/).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join("");
}

/** runAt → the child actor event that starts the content hook */
function runAtEvent(a: Actor): string {
  switch (a.meta.runAt ?? "document_end") {
    case "document_start": return "DOMDocElementInserted";
    case "document_idle": return "load";
    default: return "DOMContentLoaded";
  }
}

/** One dependency, resolved by the registry's build.rb (drop.toml [deps] → uuid + the version in the registry tree) */
interface Dep {
  name: string;
  uuid: string;
  version: string; // semver, e.g. 1.0.0 — the dl keeps /drop/<uuid>/v/<semver>/
  lib: boolean; // has lib.js (loaded into the content scope before content.js)
  wasm: boolean; // has wasm/ (the Tsubaki runtime: ctx.ops)
  ops: boolean; // has ops/*.tsubaki (words the logic is given before its own: std.tsubaki)
}
/** _stage/<name>/drop.json: what the registry knows about this drop. Absent for the built-ins. */
interface DropInfo {
  name: string;
  uuid: string;
  version?: string; // lib drops: their own semver
  lib?: boolean;
  deps: Dep[];
  /** drop.toml の [actor]: actor.ts を書かない drop(actor も Tsubaki)の meta */
  actor?: {
    id?: string;
    namespace?: string;
    version?: string;
    run_at?: string;
    name?: string;
    matches?: string[];
  };
  /** drop.toml の [permissions]: 殻に何を許してもらうか。abi/v1.json が表 */
  permissions?: Record<string, boolean | string[]>;
  /** src/<actor>/strings.toml: ロケール → 鍵 → 字。logic は t(:鍵) と書く */
  strings?: Record<string, Record<string, string>>;
}
const DROP: DropInfo | null = (() => {
  try {
    return JSON.parse(readText(path.join(ROOT, "drop.json")));
  } catch {
    return null;
  }
})();
const DEPS: Dep[] = DROP?.deps ?? [];

/**
 * 殻が drop に許していることの表(abi/v1.json)。build.rb が stage に写す。
 * ここから三つが出る: _shared/abi.generated.ts(殻が実行時に見るもの)、
 * 生成する actor.ts に埋める宣言、そして actor.json に載る日本語の行。
 */
interface Abi {
  abi: string;
  permissions: Record<
    string,
    { shape: "flag" | "names" | "level"; ja: string; names_from?: string; levels?: Record<string, string> }
  >;
  commands: Record<string, { ja: string }>;
  browser_pages: Record<string, { ja: string; url: string }>;
  effects: Record<string, { args: string[]; permission: string | null; ja: string }>;
  facts: Record<string, { permission: string | null; ja: string }>;
  tags: string[];
  web_frame_tag: string;
  settings_page: string;
  toolbar_areas: Record<string, string>;
  key_tag: string;
  key_combo: { modifiers: Record<string, string>; named: Record<string, string> };
  props: { any: string[]; prefixes: string[]; url_valued: string[]; url_schemes: string[] };
}
/**
 * 内蔵の actor(noraneko が本体と一緒に配るもの。drop.json が無い)は殻を使わないので、表も要らない。
 * 表が無いときは、許すものの行は空で、actor.json の abi も null になる。drop は表が無ければ止める。
 */
const ABI: Abi | null = (() => {
  try {
    return JSON.parse(readText(path.join(ROOT, "abi.json")));
  } catch (e) {
    if (DROP) throw e;
    return null;
  }
})();

/** 自分の名前空間。ここの pref は、書かなくても読み書きできる */
const ownPrefix = () => `noraneko.${DROP?.name ?? ""}.`;

/** drop.toml の [permissions] を、殻がそのまま見られる形に */
function permissionsOf() {
  const p = DROP?.permissions ?? {};
  const flag = (n: string) => p[n] === true;
  return {
    prefs: Array.isArray(p.prefs) ? (p.prefs as string[]) : [],
    keys: Array.isArray(p.keys) ? (p.keys as string[]) : [],
    commands: Array.isArray(p.commands) ? (p.commands as string[]) : [],
    browserPages: Array.isArray(p.browser_pages) ? (p.browser_pages as string[]) : [],
    menus: Array.isArray(p.menu) ? (p.menu as string[]) : [],
    // 段のある permission は、書いてある段そのものが答え("read" / なし)
    tabs: typeof p.tabs === "string" ? (p.tabs as string) : "",
    tabMarks: flag("tab_marks"),
    tabValues: flag("tab_values"),
    windowValues: flag("window_values"),
    prompt: flag("prompt"),
    currentUrl: flag("current_url"),
    openUrl: flag("open_url"),
    webFrame: flag("web_frame"),
    chromeStyle: flag("chrome_style"),
    ownPrefix: ownPrefix(),
    name: DROP?.name,
    uuid: DROP?.uuid,
    uuid: DROP?.uuid ?? "",
    // ロケールぜんぶを積む。同じ xpi がどの人にも降るので、選ぶのは実行時
    strings: DROP?.strings ?? {},
  };
}

/** 入れる人の画面に出る行。表の日本語に、宣言した中身を差し込む */
function grantsOf(): { name: string; ja: string }[] {
  const p = DROP?.permissions ?? {};
  const out: { name: string; ja: string }[] = [];
  for (const [name, value] of Object.entries(p)) {
    const spec = ABI?.permissions[name];
    if (!spec) continue;
    if (spec.shape === "flag") {
      if (value === true) out.push({ name, ja: spec.ja });
    } else if (spec.shape === "level") {
      // 段は一つずつ増える。その段の一文だけが出る(下の段の文は、その中に含まれる)
      const ja = spec.levels?.[String(value)];
      if (ja) out.push({ name, ja });
    } else if (Array.isArray(value) && value.length) {
      // 名前が表に載っているものは、表の日本語で並べる -- 入れる人が読むのは
      // "reverse-sidebar" ではなく「サイドバーを左右で入れ替える」のほう
      const table = spec.names_from ? (ABI as unknown as Record<string, Record<string, { ja: string }>>)[spec.names_from] : null;
      const words = value.map((v) => table?.[String(v)]?.ja ?? String(v));
      out.push({ name, ja: spec.ja.replace("{names}", words.join("、")) });
    }
  }
  return out;
}


/** The name a dep's lib.js binds in the scope (and the name the bundler maps the import to) */
export const depGlobal = (name: string) => "nora_dep_" + name.replace(/[^a-z0-9]/gi, "_");
/** resource alias of a dep. The rule is spec/drops.json in noraneko (_shared/spec.gen.ts is generated from it) */
const depAlias = (d: Dep) => specDepAlias(d.uuid, d.version);

/** It keeps logic in Tsubaki -- its own wasm/, or a dep that ships one (std). */
const wantsOps = (a: Actor) => a.wasm || DEPS.some((d) => d.wasm);
/** The worker that logic lives in (see genOpsWorker). */
const OPS_WORKER = "ops-worker.js";
/** この drop の ops を、一枚に畳んだもの。走らせる側が読むのはこれだけ。 */
const OPS_TSB = "ops.tsb";
/** One .tsubaki this drop ships: where it is now, and where it lands in the xpi. */
interface OpsFile {
  from: string;
  /** the path the child fetches it by, under the actor's base ("ops/View.tsubaki") */
  rel: string;
}

/**
 * The drop's own ops/*.tsubaki, in the order they have to be read.
 *
 * Tsubaki's `import Shapes` reads Shapes.jl beside the asking file -- but only
 * where the host offers it a file to read, and a drop's logic runs in a worker
 * with no files, only URLs. So the reading is done HERE, at build time, where
 * the files are still files: every `using`/`import` line is followed to the file
 * beside it, and what a file imports is put ahead of the file itself. By the
 * time the drop runs, the module is already declared and `import` finds it
 * without reaching for anything.
 *
 * Nothing is rewritten and nothing is glued together: the files that are read
 * are the files the author wrote, one per file, so what a reviewer reads in
 * source/ is what actually ran, and an error still names a file of its own.
 * The import line is not decoration -- it is what says "this one first".
 *
 * The entries are every ops/*.tsubaki in ops/, sorted, as before -- a file that
 * is only ever imported is simply one of them that nothing runs on its own.
 * They all sit side by side, because that is where `import` looks: beside the
 * file that asked. There is no path to write and no directory to arrange.
 */
function opsFiles(dir: string): OpsFile[] {
  const top = path.join(dir, "ops");
  let entries: string[];
  try {
    entries = [...readDir(top)]
      .filter((e) => e.isFile && e.name.endsWith(".tsubaki"))
      .map((e) => path.join(top, e.name))
      .sort();
  } catch {
    return []; // no ops/ here
  }
  const show = (f: string) => path.relative(dir, f).replaceAll(path.sep, "/");
  const out: OpsFile[] = [];
  const read = new Set<string>();
  const open: string[] = [];
  const visit = (file: string): void => {
    if (read.has(file)) return;
    if (open.includes(file)) {
      const knot = [...open.slice(open.indexOf(file)), file].map(show).join(" -> ");
      throw new Error(`ops: これらが互いを import している: ${knot}`);
    }
    open.push(file);
    const src = readText(file);
    for (const name of importsOf(src)) {
      const found = beside(path.dirname(file), name);
      if (found) visit(found);
      else {
        console.warn(
          `[webext-actors] ${show(file)}: import ${name} — 隣に ${name}.tsubaki(も .jl)も無い。` +
            "実行時は何もしない(Tsubaki の import は、無い名前には黙っている)",
        );
      }
    }
    if (/^[ \t]*include[ \t]*\(/m.test(strip(src))) {
      console.warn(
        `[webext-actors] ${show(file)}: include(...) は drop の中では動かない(worker に読む file が無い)。` +
          "分けるなら import を",
      );
    }
    open.pop();
    read.add(file);
    out.push({ from: file, rel: show(file) });
  };
  for (const e of entries) visit(e);
  return out;
}

/**
 * `Name.jl`, then `Name.tsubaki`, beside `dir` -- the order the language uses.
 *
 * The directory is READ and the name matched exactly, rather than asking the
 * filesystem whether the path exists: a mac answers yes to `Zzz.tsubaki` when
 * the file is `zzz.tsubaki`, and CI's Linux answers no. The xpi has to come out
 * the same on both, so the spelling has to be the same on both.
 */
function beside(dir: string, name: string): string | null {
  let here: Set<string>;
  try {
    here = new Set([...readDir(dir)].filter((e) => e.isFile).map((e) => e.name));
  } catch {
    return null;
  }
  for (const ext of [".jl", ".tsubaki"]) if (here.has(name + ext)) return path.join(dir, name + ext);
  return null;
}

/** the source with its comment lines taken out (Tsubaki has no multi-line string) */
const strip = (src: string) => src.split("\n").filter((l) => !l.trimStart().startsWith("#")).join("\n");

/**
 * The modules a file asks for: the FIRST segment of each `using`/`import` at the
 * start of a line, which is the one that names a file (`using Outer.Inner` reads
 * Outer). Line-led on purpose -- that is the only place the grammar puts them,
 * and it keeps a string or a trailing comment from looking like one.
 */
function importsOf(src: string): string[] {
  const names = new Set<string>();
  for (const line of strip(src).split("\n")) {
    const m = /^[ \t]*(?:using|import)[ \t]+([A-Za-z_][A-Za-z0-9_]*)/.exec(line);
    if (m) names.add(m[1]);
  }
  return [...names];
}

/** Where the Tsubaki VM is: a dep's wasm/ (std) or this actor's own. */
const runtimeBase = (a: Actor) => {
  const d = DEPS.find((x) => x.wasm);
  return d ? `resource://${depAlias(d)}/wasm/` : `resource://noraneko-builtin/${a.dir}/wasm/`;
};

/**
 * 走らせる側が読む .tsb を、読む順に。deps の言葉(std)が先、この drop 自身のが
 * あと -- 一枚目が VM を起こして、続きはその global scope の上に足される
 * (tsbvm の `tsb_load`)。
 *
 * deps のぶんは、その lib 自身の xpi から読む。前は一枚ずつ写して配っていた
 * (std.tsubaki が九枚の drop に入っていた)-- 殻を lib に出したのと同じ形で、
 * 配るのは一枚。
 */
function opsSheets(a: Actor): string[] {
  const sheets = DEPS.filter((d) => d.ops).map((d) => `resource://${depAlias(d)}/${OPS_TSB}`);
  if (opsFiles(path.join(ROOT, a.dir)).length > 0) {
    sheets.push(`resource://noraneko-builtin/${a.dir}/${OPS_TSB}`);
  }
  return sheets;
}

interface Actor {
  dir: string;
  meta: ActorMeta;
  methods: Array<{ name: string; arity: number }>;
  /** <dir>/wasm/main.bc.wasm.js exists: the actor keeps its logic in Tsubaki */
  wasm: boolean;
}

/**
 * actor.ts を書かない drop: ops/*.tsubaki と drop.toml の [actor] だけ。
 * その二つから、どの drop でも同じ形の actor.ts をここで書く(stage の中だけ。
 * xpi の source/ にも入るので、入れる人はこの殻もそのまま読める)。
 */
/**
 * build が殻を着せた actor の名前。**印を押せるのは、ここに居るものだけ** --
 * 自分で actor.ts を書いた drop は、特権のコードを持っているので押せない。
 */
const SHELLED = new Set<string>();

function writeTsubakiActors(): void {
  for (const entry of readDir(ROOT)) {
    if (!entry.isDirectory || entry.name.startsWith("_") || entry.name === "node_modules") continue;
    const dir = path.join(ROOT, entry.name);
    if (exists(path.join(dir, "actor.ts")) || !exists(path.join(dir, "ops"))) continue;
    const a = DROP?.actor;
    if (!a) throw new Error(`${entry.name}: actor.ts が無い drop には drop.toml の [actor] が要る`);
    for (const field of ["id", "namespace", "version", "matches"] as const) {
      if (!a[field] || (field === "matches" && a.matches?.length === 0)) {
        throw new Error(`${entry.name}: drop.toml の [actor] に ${field} が無い`);
      }
    }
    const files = opsFiles(dir).map((f) => f.rel);
    if (files.length === 0) throw new Error(`${entry.name}: ops/*.tsubaki が無い`);
    // 殻は lib(std-actor)から来る。無ければ import 先が無いので、ここで言う
    if (!DEPS.some((d) => d.name === "std-actor")) {
      throw new Error(
        `${entry.name}: 殻(std-actor)が [deps] に無い。drop.toml に std = "<uuid>"(umbrella)を書く`,
      );
    }
    const meta = {
      id: a.id,
      version: a.version,
      namespace: a.namespace,
      matches: a.matches,
      ...(a.run_at ? { runAt: a.run_at } : {}),
      ...(a.name ? { actor: a.name } : {}),
    };
    // この drop が drop.toml で宣言したもの。殻はこれを持って断る
    const policy = permissionsOf();
    fs.writeFileSync(
      path.join(dir, "actor.ts"),
      `// SPDX-License-Identifier: MPL-2.0
// GENERATED by build.ts. この drop の actor は Tsubaki で書かれている:
// 直すのは ${files.join(" / ")} と drop.toml の [actor]。
//
// 殻は lib の std-actor。logic が答える三つの door(setup / start / dispatch)
// を呼んで、返ってきた view を描き、effects を carry out する。殻の bytes は
// その lib に一枚だけあって、ここには入らない(この drop に残るのは、下の宣言だけ)。

import { defineContent, defineParent, type ActorMeta } from "../_shared/defineActor.ts";
import { runTsubakiActor } from "std-actor";

export const meta: ActorMeta = ${JSON.stringify(meta, null, 2)};

export const parent = defineParent({});

export const content = defineContent<typeof parent>((_parent, ctx) => {
  runTsubakiActor(ctx, ${JSON.stringify(policy)}).catch((e) =>
    console.error("[${entry.name}] failed:", e)
  );
});
`,
    );
    SHELLED.add(entry.name);
    console.log(`[webext-actors] ${entry.name}: actor は Tsubaki(${files.join(", ")})。標準の actor.ts を書いた`);
  }
}

function exists(p: string): boolean {
  try {
    fs.statSync(p);
    return true;
  } catch {
    return false;
  }
}

function discoverActorDirs(): string[] {
  const dirs: string[] = [];
  for (const entry of readDir(ROOT)) {
    if (!entry.isDirectory) continue;
    if (entry.name.startsWith("_") || entry.name === "node_modules") continue;
    try {
      fs.statSync(path.join(ROOT, entry.name, "actor.ts"));
      dirs.push(entry.name);
    } catch {
      // no actor.ts here
    }
  }
  return dirs.sort();
}

// actor.ts を、走らせて meta と parent を読む。Node は .ts の型を剥がせるが、JSX(.tsx)と、
// dep の lib(名前で引く .ts)の中までは面倒を見ない。deno はそれを全部やってくれていた。
// なので一度 rolldown で一枚の .mjs に束ねてから import する(tsconfig の jsx をそのまま使う)。
// 走るのは module の top level だけ(top level は純粋に、という約束。README)。
const META = path.join(ROOT, "_meta");
async function importActor(dir: string): Promise<Record<string, unknown>> {
  const file = path.join(META, dir, "actor.mjs");
  await rolldown({
    input: path.join(ROOT, dir, "actor.ts"),
    platform: "node",
    tsconfig: path.join(ROOT, "tsconfig.json"),
    external: [/^resource:\/\//, /^chrome:\/\//],
    logLevel: "silent",
    output: { file, format: "esm" },
  });
  return await import(pathToFileURL(file).href);
}

async function loadActor(dir: string): Promise<Actor> {
  const mod = await importActor(dir);
  const meta = mod.meta as ActorMeta;
  const parent = mod.parent as Record<string, (...a: unknown[]) => unknown>;
  const methods = Object.keys(parent).map((name) => ({
    name,
    arity: parent[name].length,
  }));
  let wasm = false;
  try {
    fs.statSync(path.join(ROOT, dir, "wasm", "main.bc.wasm.js"));
    wasm = true;
  } catch {
    // no wasm here
  }
  return { dir, meta, methods, wasm };
}

// wasm/ (the Tsubaki glue + .wasm) and ops/*.tsubaki go into _dist/<dir>/ as
// they are: the child loads them by URL at run time.
function copyTree(from: string, to: string): void {
  fs.mkdirSync(to, { recursive: true });
  for (const e of readDir(from)) {
    const src = path.join(from, e.name);
    const dst = path.join(to, e.name);
    if (e.isDirectory) copyTree(src, dst);
    else fs.copyFileSync(src, dst);
  }
}
function copyRuntimeFiles(a: Actor): void {
  if (a.wasm) copyTree(path.join(ROOT, a.dir, "wasm"), path.join(DIST, a.dir, "wasm"));
  // deps の言葉(std)は、もうここには写さない。その lib 自身の xpi に一枚だけ
  // あって、走らせる側がそこから読む(opsSheets)。読むためのソースも、lib の
  // source/ops/ に一枚 -- 入れる人が読める場所は変わらない。
  // exactly the files that will be read, in their own places: a file reached
  // only by an import keeps the path its importer names it by
  for (const f of opsFiles(path.join(ROOT, a.dir))) {
    const dst = path.join(DIST, a.dir, f.rel);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(f.from, dst);
  }
  // ...そして、その全部を一枚に畳んだもの。走らせる側が読むのはこちらで、
  // 上の .tsubaki は読むためのもの(入れる人が、何が動くのかを読める)
  foldOps(a);
}

/**
 * ops/*.tsubaki を一枚の .tsb に畳む。**その package 自身のぶんだけ** -- deps の
 * 言葉(std)は、その lib が自分で畳んだものを配る。走らせる側が二枚読む
 * (tsbvm の `tsb_load`)。
 *
 * 走らせる側(std の runtime)は parser を持たない。ソースはもう配らず、
 * 命令列だけを配る。
 *
 * 別々に畳むと call cache のセルの番号がぶつかる、と前はここに書いてあった。
 * あれは木を歩く runtime(OCaml)の話で、**いまの Rust の VM は cache の
 * operand を一つも見ていない**(`Load` `Store` `Binop` `Call` `LoadIndex`
 * `Qcall` `CallKw` `CallSplat` と `Func.cache`、ぜんぶ `_` で捨てている)。
 *
 * 同じ入力なら必ず同じバイトが出る道具です(tooling/VENDORED.md)。
 */
function fold(files: OpsFile[], out: string, who: string): void {
  // 渡すのは ROOT からの**相対**の名前。.tsb はファイルの名前をそのまま
  // 覚えていて、転んだときにそれを言う -- 絶対パスを渡すと、組んだ人の家の
  // 名前が xpi に入るし、組む場所が違うと出るバイトも変わる(同じ入力なら
  // 同じバイト、という約束が崩れる)。
  const names = files.map((f) => path.relative(ROOT, f.from));
  // 畳むものが無いことがある(自分の ops を持たない drop)。無いものを畳もうと
  // すると tsubakic は usage を出して転ぶので、ここで降りる -- 走らせる側も、
  // 読むものが一枚減るだけ。
  if (names.length === 0) return;
  const r = spawnSync(process.execPath, [path.join(ROOT, "tsubakic", "tsubakic.bc.wasm.js"), out, ...names], {
    cwd: ROOT,
    encoding: "utf8",
  });
  if (r.status !== 0) {
    throw new Error(`${who}: ops を .tsb に畳めなかった\n${r.stderr}`);
  }
}

function foldOps(a: Actor): void {
  fold(opsFiles(path.join(ROOT, a.dir)), path.join(DIST, a.dir, OPS_TSB), a.dir);
}

/**
 * deps の言葉を、その lib が配るのと同じように一枚に畳む。**xpi には入らない**
 * (_dist の外に置く)-- 入れる人には、lib 自身の xpi から届く。ここで畳むのは、
 * 手元で起こしてみる道具が読むため(scripts/run-ops.cjs と、その上の smoke /
 * check-drop.rb / drop-test.rb)。
 *
 * 覚えているファイルの名前が lib 自身が畳むときと違う(こちらは
 * `_deps/<dep>/ops/…`)ので、出るバイトも少し違う -- 転んだときに言う名前だけの差。
 * 配られるのは lib が畳んだほうだけ。
 */
function foldDepOps(): void {
  for (const d of DEPS.filter((x) => x.ops)) {
    const dir = path.join(ROOT, "_deps", d.name);
    fold(opsFiles(dir), path.join(dir, OPS_TSB), d.name);
  }
}

function genManifest(a: Actor): string {
  // Container only (like newtab@mozilla.org): id / version / hidden. No content_scripts,
  // no experiment_apis, no background. Everything runs through the JSWindowActor pair.
  const manifest = {
    manifest_version: 2,
    name: a.dir,
    version: a.meta.version,
    browser_specific_settings: { gecko: { id: a.meta.id } },
    hidden: true,
  };
  return JSON.stringify(manifest, null, 2) + "\n";
}

/**
 * sandbox の印。押す条件は三つ、どれも組んだ側が知っていること:
 *   1. 殻を着せた actor である(木に自分の actor.ts が無い)
 *   2. 親プロセスで呼べる関数が一つも無い
 *   3. dep が殻として読まれる lib だけ(いまの std 一族)
 * ブラウザ側はこれを**読むだけ**。前は settings が actor.ts の中身を正規表現で
 * 見て当てていて、39 行なら sandbox、40 行なら違う、という読みかたになっていた。
 */
function stampOf(a: Actor): { logic: string; permissions: Record<string, unknown> } | null {
  if (!SHELLED.has(a.dir)) return null;
  if (a.methods.length > 0) return null;
  // 殻として読まれるもの(lib.js)と、殻の runtime(wasm)だけ。ふつうの drop を
  // dep にしたら、その drop の JS が同じ scope に来るので、印は押さない
  if (DEPS.some((d) => !d.lib && !d.wasm)) return null;
  return { logic: "tsubaki", permissions: DROP?.permissions ?? {} };
}

/** Registration options + what a person can read before installing (methods, pages) */
function genActorJson(a: Actor): string {
  const web = a.meta.matches.some((m) => /^(\*|https?):\/\//.test(m));
  // the browser window itself (chrome://browser/content/browser.xhtml): the content hook then
  // runs inside that window, with gBrowser and everything else in reach
  const chrome = a.meta.matches.some((m) => m.startsWith("chrome://browser/"));
  const j = {
    name: actorName(a),
    id: a.meta.id,
    version: a.meta.version,
    matches: a.meta.matches,
    event: runAtEvent(a),
    methods: a.methods.map((m) => m.name),
    replaces: a.meta.replaces ?? null,
    // pages in the parent process (chrome://, about:preferences) and in every content process
    // (about:newtab lives in "privilegedabout"). Web pages only when a match says so (dev localhost).
    includeParent: true,
    ...(DEPS.length ? { deps: DEPS } : {}),
    includeChrome: chrome,
    safeForUntrustedWebProcess: web,
    // "ページを読み込む窓を置く": this drop's view may say <browser>. Only a drop
    // whose actor is written in Tsubaki declares it (drop.toml [actor]); one
    // that writes its own actor.ts could always make one, and says so by being
    // JS that a reviewer reads line by line.
    webFrame: permissionsOf().webFrame,
    // 入れる人の画面はこれを読む。殻の語彙ぜんぶではなく、この drop が宣言した行だけ。
    abi: ABI?.abi ?? null,
    permissions: grantsOf(),
    // 「宣言した以外のことはできない」と言い切れるのは、この drop に自分の JS が
    // 一枚も無いとき。読んで当てるのではなく、組んだ側が押す印。
    sandbox: stampOf(a),
  };
  return JSON.stringify(j, null, 2) + "\n";
}

function genParentModule(a: Actor): string {
  const name = actorName(a);
  return `// SPDX-License-Identifier: MPL-2.0
// GENERATED by build.ts. Edit ${a.dir}/actor.ts instead.
//
// JSWindowActorParent for ${name}: every sendQuery(method, args) from the child
// becomes parent[method](...args) in the main process (actor.mjs).

const METHODS = [${a.methods.map((m) => `"${m.name}"`).join(", ")}];

export class ${name}Parent extends JSWindowActorParent {
  async receiveMessage(message) {
    if (!METHODS.includes(message.name)) {
      throw new Error(\`${name}: unknown method \${message.name}\`);
    }
    const { parent } = ChromeUtils.importESModule(
      "resource://noraneko-builtin/${a.dir}/actor.mjs",
    );
    return parent[message.name](...(message.data ?? []));
  }
}
`;
}

function genChildModule(a: Actor): string {
  const name = actorName(a);
  return `// SPDX-License-Identifier: MPL-2.0
// GENERATED by build.ts. Edit ${a.dir}/actor.ts instead.
//
// JSWindowActorChild for ${name}: on ${runAtEvent(a)} it loads content.js into this
// process with \`window\` / \`document\` / \`exportFunction\` / \`__nora\` on the scope
// chain (loadSubScript), so the content hook reads like a content script but runs
// with this actor's privileges. It is the same shape as Firefox's AboutNewTabChild.

export class ${name}Child extends JSWindowActorChild {
  #ran = false;
  #onDestroy = [];
${wantsOps(a) ? tsubakiWorker(a) : ""}
  handleEvent(event) {
    if (event.type !== "${runAtEvent(a)}" || this.#ran) return;
    this.#ran = true;
    const win = this.contentWindow;
    if (!win) return;
    const actor = this;
    const scope = {
      window: win,
      document: win.document,
      exportFunction: (fn, target, options) => Cu.exportFunction(fn, target, options),
      // timers of the window, not of this module's global (which has none):
      // preact's hooks schedule effects with them, and they stop with the window
      setTimeout: win.setTimeout.bind(win),
      clearTimeout: win.clearTimeout.bind(win),
      requestAnimationFrame: win.requestAnimationFrame.bind(win),
      cancelAnimationFrame: win.cancelAnimationFrame.bind(win),
      queueMicrotask: win.queueMicrotask.bind(win),
      __nora: {
        call: (method, args) => actor.sendQuery(method, args),
        expose(funcs) {
          for (const [n, fn] of Object.entries(funcs)) {
            Cu.exportFunction(fn, win, { defineAs: n });
          }
        },
        onDestroy: (fn) => actor.#onDestroy.push(fn),
        base: "resource://noraneko-builtin/${a.dir}/",
        ${wantsOps(a) ? "tsubaki: actor.#tsubaki()," : "tsubaki: undefined,"}
      },
    };
    try {
${DEPS.filter((d) => d.lib).map((d) => `      // dep ${d.name} ${d.version}: binds ${depGlobal(d.name)} in the scope
      Services.scriptloader.loadSubScriptWithOptions("resource://${depAlias(d)}/lib.js", { target: scope, ignoreCache: true });`).join("\n")}
      Services.scriptloader.loadSubScript(
        "resource://noraneko-builtin/${a.dir}/content.js",
        scope,
      );
    } catch (e) {
      console.error("[${name}] content.js failed:", e);
    }
  }

  // The actor was unregistered (drop removed or replaced) or the window is going
  // away: give the content hook its chance to put things back. Last placed,
  // first taken out (a view is unmounted before the box it was mounted in goes).
  didDestroy() {
    for (const fn of this.#onDestroy.splice(0).reverse()) {
      try {
        fn();
      } catch (e) {
        console.error("[${name}] cleanup failed:", e);
      }
    }
  }
}
`;
}

// The actor keeps its logic in Tsubaki (wasm/), and it runs in a Worker of this
// actor's own -- one per window, terminated when the actor goes.
//
// A worker, rather than the thread the view is on, because of where the ceiling
// is: Firefox treats wasm compilation as eval and refuses it in the parent
// process (a browser-window actor IS the parent process), and no principal gets
// around that on the main thread. Inside a worker, wasm is governed by the
// worker's own CSP and nothing else -- see ContentSecurityPolicyAllows in
// dom/workers/RuntimeService.cpp, where only `eval` goes through
// nsContentSecurityUtils. A worker loaded from resource:// has no CSP, so
// compiling there is an ordinary thing. Measured before it was built on: main
// thread "blocked by CSP", worker ok, with this very runtime.
//
// A plain Worker rather than a ChromeWorker, though wasm compiles in either.
// Started from the parent's chrome, the two globals differ by exactly two names
// -- `ChromeWorker` and `ctypes` -- and `ctypes` is the one property that cannot
// be deleted or overwritten (writable:false, configurable:false). It opens any
// dylib and calls into it, so it is a door out of the browser that no amount of
// pruning can shut. Measured 2026-09-13 on this build: pruning a ChromeWorker's
// global down to an allowlist leaves ["ctypes"]; the same prune in a plain
// Worker leaves []. Everything the runtime needs is in both.
//
// It is the better shape anyway: the logic is off the view's thread, there is
// no second process to keep, and what crosses postMessage is structured-cloned
// -- which the drop's own data (a state, an action, a frame of view and
// effects) already is. Closures never cross, and never needed to.
function tsubakiWorker(a: Actor): string {
  const name = actorName(a);
  return `
  #tsubaki() {
    const worker = new Worker("resource://noraneko-builtin/${a.dir}/${OPS_WORKER}", {
      name: "${name} tsubaki",
    });
    const waiting = new Map();
    let n = 0;
    worker.onmessage = (event) => {
      const { id, ok, err } = event.data;
      const pending = waiting.get(id);
      if (!pending) return;
      waiting.delete(id);
      if (err === undefined) pending.resolve(ok);
      else pending.reject(new Error(err));
    };
    worker.onerror = (event) => {
      console.error("[${name} tsubaki]", event.message ?? event);
    };
    const ask = (op, data) =>
      new Promise((resolve, reject) => {
        const id = ++n;
        waiting.set(id, { resolve, reject });
        worker.postMessage({ id, op, ...data });
      });
    // the runtime's glue and the sheets to read: the worker is handed the URLs
    // rather than knowing them, so build-drop.rb's rewrite (which only touches
    // the .sys.mjs files) still reaches them
    const ready = ask("init", {
      runtime: "${runtimeBase(a)}tsbvm.wasm",
      // 読む順は、畳んだ側が決めている。deps の言葉(std)が先、この drop の
      // ぶんがあと
      sheets: ${JSON.stringify(opsSheets(a))},
    });
    this.#onDestroy.push(() => worker.terminate());
    return {
      ready: ready.then(() => undefined),
      call: async (name, ...args) => {
        await ready;
        return ask("call", { name, args });
      },
    };
  }
`;
}

/**
 * The worker itself. It knows two verbs and nothing else: the host hands it the
 * URLs it needs, it brings the Tsubaki runtime up and feeds it the one folded
 * `.tsb`, and then answers `call` by id.
 *
 * ソースを読む口(`eval` / `load`)は、もう無い -- 走らせる側に parser が
 * 入っていないので、あっても「読めない」と言うだけになる。
 */
function genOpsWorker(a: Actor): string {
  return `// SPDX-License-Identifier: MPL-2.0
// GENERATED by build.ts. Edit ${a.dir}/actor.ts (and its ops/*.tsubaki) instead.
//
// ${actorName(a)}'s logic, in a Worker. See tsubakiWorker() in build.ts for
// why a worker: on the main thread of the parent process, wasm cannot be
// compiled at all.

let up;

// 走らせるのは Tsubaki の VM(Rust)。素の wasm ひとつで、import を一つも
// 持たない -- glue も、document のふりも要らない。渡すのはバイトで、
// 返るのもバイト。
async function bringUp(runtime) {
  const bytes = await (await fetch(runtime)).arrayBuffer();
  const { instance } = await WebAssembly.instantiate(bytes, {});
  return instance.exports;
}

/** バイトを VM 自身のメモリに置いて、その場所と長さを返す */
function put(vm, bytes) {
  const ptr = vm.tsb_alloc(bytes.length);
  new Uint8Array(vm.memory.buffer, ptr, bytes.length).set(bytes);
  return [ptr, bytes.length];
}

/** 出た文字(答えの JSON、または止まった理由) */
function out(vm) {
  return new TextDecoder().decode(
    new Uint8Array(vm.memory.buffer, vm.tsb_out_ptr(), vm.tsb_out_len()),
  );
}

onmessage = async (event) => {
  const { id, op } = event.data;
  try {
    if (op === "init") {
      up ??= bringUp(event.data.runtime);
      const vm = await up;
      // ここには parser が無いので、読むのは畳んだ命令列のほう。読む順は
      // build.ts が決めている -- 一枚目が VM を起こして(tsb_run)、続きは
      // その global scope の上に足される(tsb_load)
      let first = true;
      for (const url of event.data.sheets ?? []) {
        const tsb = new Uint8Array(await (await fetch(url)).arrayBuffer());
        const code = first ? vm.tsb_run(...put(vm, tsb)) : vm.tsb_load(...put(vm, tsb));
        first = false;
        const printed = out(vm);
        if (code !== 0) throw new Error(printed);
        if (printed) console.log("[tsubaki]", printed.trimEnd());
      }
      postMessage({ id, ok: true });
      return;
    }
    const vm = await up;
    switch (op) {
      // 引数と答えは JSON で越える。closure は越えない -- worker から出る
      // ものは構造化クローンされるので、もともと越えられない
      case "call": {
        const enc = new TextEncoder();
        const name = put(vm, enc.encode(event.data.name));
        const args = put(vm, enc.encode(JSON.stringify(event.data.args ?? [])));
        if (vm.tsb_call(...name, ...args) !== 0) throw new Error(out(vm));
        postMessage({ id, ok: JSON.parse(out(vm)) });
        return;
      }
      default:
        throw new Error("unknown op " + op);
    }
  } catch (e) {
    postMessage({ id, err: String((e && e.message) || e) });
  }
};
`;
}

/**
 * 殻を呼ぶ一枚。`runContent` は ctx(io / expose / ops)を組んで hook を呼ぶだけの
 * ところで、**どの drop でも同じ**もの。std-actor があるならそちらから取る --
 * 同じ bytes を drop の数だけ配らずに済むし、入れる人が読むのは自分の drop だけになる。
 * 無いとき(noraneko の built-in actor)は、vendor した _shared/ をそのまま束ねる。
 */
function genContentEntry(a: Actor): string {
  const shell = DEPS.some((d) => d.name === "std-actor") ? '"std-actor"' : '"../../_shared/contentRuntime.ts"';
  return `// SPDX-License-Identifier: MPL-2.0
// GENERATED by build.ts.
import { content, meta } from "../../${a.dir}/actor.ts";
import { runContent } from ${shell};
runContent(meta, content);
`;
}

// Re-export only `parent` so the parent bundle tree-shakes out the content hook
// (and birpc): none of that should ship in the main-process module.
function genParentEntry(a: Actor): string {
  return `// SPDX-License-Identifier: MPL-2.0
// GENERATED by build.ts.
export { parent } from "../../${a.dir}/actor.ts";
`;
}

/** What one actor's xpi contains (besides source/, which build-drop.rb adds) */
export const ACTOR_FILES = [
  "manifest.json",
  "actor.json",
  "parent.sys.mjs",
  "child.sys.mjs",
  "actor.mjs",
  "content.js",
];

function genJarMn(actors: Actor[]): string {
  const header =
    "noraneko.jar:\n% resource noraneko-builtin %nora-builtin/ contentaccessible=yes";
  const files = actors.flatMap((a) =>
    [...ACTOR_FILES, ...(wantsOps(a) ? [OPS_WORKER] : [])].map(
      (f) => `nora-builtin/${a.dir}/${f} (${a.dir}/${f})`,
    ),
  );
  files.push("nora-builtin/builtins.json (builtins.json)");
  return `${header}\n ${files.join("\n ")}\n`;
}

// xpi の JS は人が読む。build-drop.rb と同じ判定(400 字を超える行は minify と見なす)を
// ここでも走らせて、早く落ちる。
async function assertReadable(path: string): Promise<void> {
  const text = await fs.promises.readFile(path, "utf8");
  const n = text.split("\n").findIndex((l) => l.length > 400);
  if (n >= 0) throw new Error(`${path}:${n + 1} looks minified (line > 400 chars). drop の JS は読める形で`);
}

// 誰の機械で組んでも同じ bytes になるように。rolldown は取り込んだ file の在処を
// `//#region <path>` として残すが、それは outDir からの相対 ── npm の cache が
// 家のどこに在るかで変わる(CI は `../../../../../.cache/deno/npm/…`、mac は
// `../../../../Library/Caches/deno/npm/…`)。同じ source から違う bytes が出ると、
// 「配られている xpi は、この source から組んだもの」を手元で確かめられなくなる。
// それに、組んだ人の家の中の並びを、入れる人みんなに配ることにもなる。
// package の名前と版だけに書き換える ── 読む人にはそのほうが分かりやすい
function installedVersion(name: string): string | null {
  try {
    return JSON.parse(readText(path.join(ROOT, "node_modules", name, "package.json"))).version ?? null;
  } catch {
    return null;
  }
}

async function sameEverywhere(file: string): Promise<void> {
  const text = await fs.promises.readFile(file, "utf8");
  const fixed = text
    .replace(
      /^(\/\/#(?:region|endregion) ).*?\/npm\/registry\.npmjs\.org\/(.*)$/gm,
      (_m, head: string, rest: string) => `${head}npm:${rest}`,
    )
    // npm(node_modules)で組んだときも同じ字に: `../../node_modules/birpc/dist/x.mjs` → `npm:birpc/4.2.0/dist/x.mjs`
    // (deno の cache が `registry.npmjs.org/<name>/<version>/…` と並べていたのと同じ形にする)
    .replace(
      /^(\/\/#(?:region|endregion) )(?:.*\/)?node_modules\/((?:@[^/]+\/)?[^/]+)\/(.*)$/gm,
      (m, head: string, name: string, rest: string) => {
        const v = installedVersion(name);
        return v ? `${head}npm:${name}/${v}/${rest}` : m;
      },
    );
  if (fixed !== text) await fs.promises.writeFile(file, fixed);
}

async function runTsdown(config: string, actorDir: string): Promise<void> {
  // tsdown は node_modules/.bin のもの(package.json の版、package-lock.json が決める)
  const bin = path.join(ROOT, "node_modules", ".bin", process.platform === "win32" ? "tsdown.cmd" : "tsdown");
  const r = spawnSync(bin, ["-c", config, `--env.MODE=${mode}`], {
    cwd: ROOT,
    env: { ...process.env, WEBEXT_ACTOR: actorDir },
    stdio: "inherit",
  });
  if (r.status !== 0) {
    throw new Error(`tsdown failed for ${config} (${actorDir})`);
  }
}

// A lib drop (drop.json lib: true): no actor. lib/index.ts is bundled to
// _dist/lib/lib.js, an IIFE that binds nora_dep_<name> in whatever scope it is
// loaded into; wasm/ is copied beside it. build-drop.rb packs _dist/lib as lib.xpi.
async function buildLib(): Promise<void> {
  const out = path.join(DIST, "lib");
  fs.mkdirSync(out, { recursive: true });
  let hasLib = false;
  try {
    fs.statSync(path.join(ROOT, "lib", "index.ts"));
    hasLib = true;
  } catch {
    // wasm only
  }
  if (hasLib) {
    await runTsdown("tsdown.lib.config.ts", "lib");
    await sameEverywhere(path.join(out, "lib.js"));
    await assertReadable(path.join(out, "lib.js"));
  }
  let hasWasm = false;
  try {
    fs.statSync(path.join(ROOT, "wasm"));
    copyTree(path.join(ROOT, "wasm"), path.join(out, "wasm"));
    hasWasm = true;
  } catch {
    // no wasm
  }
  let hasOps = false;
  try {
    fs.statSync(path.join(ROOT, "ops"));
    // 読むためのソースはそのまま(入れる人が、何が動くのかを読める)。
    // 走らせる側が読むのは、その隣に畳んだ一枚のほう。
    copyTree(path.join(ROOT, "ops"), path.join(out, "ops"));
    fold(opsFiles(ROOT), path.join(out, OPS_TSB), DROP!.name);
    hasOps = true;
  } catch {
    // no ops
  }
  const manifest = {
    manifest_version: 2,
    name: DROP!.name,
    version: DROP!.version ?? "0.0.0",
    browser_specific_settings: { gecko: { id: `${DROP!.name}@noraneko.app` } },
    hidden: true,
  };
  fs.writeFileSync(path.join(out, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
  fs.writeFileSync(
    path.join(out, "lib.json"),
    JSON.stringify({ name: DROP!.name, uuid: DROP!.uuid, version: DROP!.version, global: hasLib ? depGlobal(DROP!.name) : null, wasm: hasWasm, ops: hasOps, deps: DEPS }, null, 2) + "\n",
  );
  console.log(`[webext-actors] lib ${DROP!.name}: ${[hasLib ? "lib.js" : "", hasWasm ? "wasm/" : "", hasOps ? "ops/" : ""].filter(Boolean).join(" ")}`);
}

// --- main ---

if (DROP?.lib) {
  await buildLib();
  console.log("[webext-actors] build complete.");
  process.exit(0);
}


foldDepOps();
writeTsubakiActors();
const actorDirs = discoverActorDirs();
const actors = await Promise.all(actorDirs.map(loadActor));

fs.rmSync(DIST, { recursive: true, force: true });
fs.rmSync(GEN, { recursive: true, force: true });
fs.rmSync(META, { recursive: true, force: true });

const builtins = [];
for (const a of actors) {
  const outDir = path.join(DIST, a.dir);
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, "manifest.json"), genManifest(a));
  fs.writeFileSync(path.join(outDir, "actor.json"), genActorJson(a));
  fs.writeFileSync(path.join(outDir, "parent.sys.mjs"), genParentModule(a));
  fs.writeFileSync(path.join(outDir, "child.sys.mjs"), genChildModule(a));
  if (wantsOps(a)) fs.writeFileSync(path.join(outDir, OPS_WORKER), genOpsWorker(a));

  const genDir = path.join(GEN, a.dir);
  fs.mkdirSync(genDir, { recursive: true });
  fs.writeFileSync(
    path.join(genDir, "content.entry.ts"),
    genContentEntry(a),
  );
  fs.writeFileSync(
    path.join(genDir, "parent.entry.ts"),
    genParentEntry(a),
  );

  builtins.push({
    id: a.meta.id,
    version: a.meta.version,
    pref: `noraneko.webext-actors.${a.dir}.enabled`,
    res_url: `resource://noraneko-builtin/${a.dir}/`,
    actor: JSON.parse(genActorJson(a)),
  });
}

fs.writeFileSync(
  path.join(DIST, "builtins.json"),
  JSON.stringify(builtins, null, 2) + "\n",
);
fs.writeFileSync(path.join(DIST, "jar.mn"), genJarMn(actors));
fs.writeFileSync(
  path.join(DIST, "moz.build"),
  `JAR_MANIFESTS += ["jar.mn"]\n`,
);

console.log(
  `[webext-actors] generated ${actors.length} actor(s): ${actorDirs.join(", ")}`,
);

for (const a of actors) {
  await runTsdown("tsdown.actor.config.ts", a.dir);
  await runTsdown("tsdown.content.config.ts", a.dir);
  await sameEverywhere(path.join(DIST, a.dir, "content.js"));
  await assertReadable(path.join(DIST, a.dir, "content.js"));
  copyRuntimeFiles(a);
}

console.log("[webext-actors] build complete.");
