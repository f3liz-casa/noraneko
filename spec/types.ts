// SPDX-License-Identifier: MPL-2.0
/**
 * Drops の約束の型。入れる側(browser-features/modules の Drops.sys.mts と drops/)と、
 * 見せる側(browser-features/settings)が、どちらもここを import type で読む。写しは持たない。
 * 名前と別名の規則は drops.json(TS と Ruby に生成される)。
 *
 * 足すのは spec の minor、変えるのは major(drops.json の "spec")。
 */

// ---- Registry(元は modules/drops/registry.sys.mts)
/** drop を配る registry(iOS の代替ストアと同じ絵: 既定の一つ + 本人が足したもの) */
export interface Registry {
  name: string;
  base: string; // 例: https://dl.f3liz.casa/drop  → <base>/<uuid>/manifest.json
  identity: string; // 判を押す workflow(Fulcio の cert の SAN)
  issuer: string;
}

// ---- DropEntry(元は modules/drops/registry.sys.mts)
export interface DropEntry {
  id: string;
  name: string;
  version: string;
  file: string;
  sha256: string;
  size: number;
}

// ---- Shot(元は modules/drops/registry.sys.mts)
/** 絵の一枚。どの entry の xpi に入っているかを、manifest が覚えている */
export interface Shot {
  file: string;
  type?: string;
  size?: number;
  in: string;
}

// ---- DropManifest(元は modules/drops/registry.sys.mts)
export interface DropManifest {
  uuid: string;
  name: string; // 札(registry の中の dir の名前)
  note?: string;
  /** 言葉ごとの一言({ en: "...", ja: "..." })。まだ registry は書かない(提案)。無ければ note */
  notes?: Record<string, string>;
  contact?: string[]; // 作者の連絡先。"gh/<user>" "mail/<addr>" "social/<@user@host か URL>" か URL(drop.toml から CI が写す)
  source?: { repo?: string; commit?: string; commit_time?: string; path?: string };
  entries: DropEntry[];
  lib?: boolean; // library drop(actor を持たない。使う drop の scope に読まれる)
  deps?: DepRef[];
  /**
   * 96px までの PNG。同じ bytes が **xpi の中**(`in` の xpi の `icon.png`)と、
   * **manifest の隣**(dl の `/drop/<uuid>/<file>`)の両方にある。
   * 一枚を見るときは落とした xpi から読む(取りに行かない)。棚は落とす前なので隣のほうを使い、
   * 配る側がこの sha256 を照らしてからでないと返さない。
   */
  icon?: { file: string; type?: string; size?: number; sha256: string; in?: string };
  /** xpi の中の絵。落として判を見たあと(= 一枚を開いたとき)だけ読む */
  shots?: Shot[];
}

// ---- DepRef(元は modules/drops/registry.sys.mts)
/** 使う library drop。registry の build が版を固定して manifest に写す(組み直さない限り古いまま) */
export interface DepRef {
  name: string;
  uuid: string;
  version: string; // semver(1.0.0)。dl の /drop/<uuid>/v/<semver>/ から落とす
  lib: boolean; // lib.js を持つ(content の scope に先に読む)
  wasm: boolean; // wasm/ を持つ(Tsubaki の runtime)
}

// ---- AttestationCheck(元は modules/sigstore/Sigstore.sys.mts)
export interface AttestationCheck {
  who: string;
  identity: string;
  issuer: string;
  ok: boolean;
  reason?: string;
  logIndex?: number;
  rekorUrl?: string;
}

// ---- InstalledDrop(元は modules/drops/storage.sys.mts)
export interface InstalledDrop {
  name?: string; // 札(manifest の name)
  ids: string[];
  files: string[];
  versions: string[];
  actors?: string[]; // 登録した JSWindowActor の名前(外すときに使う)
  deps?: (DepRef & { file: string })[]; // 一緒に入れた library(profile の deps/<uuid>/<version>)
  at: number;
  note?: string;
  registry?: string;
}

// ---- InspectedDep(元は modules/drops/inspect.sys.mts)
/** 見た library drop。使う drop の一枚に一緒に出す */
export interface InspectedDep extends DepRef {
  attestations: AttestationCheck[];
  manifest: DropManifest;
  entries: { file: string; version: string; sha256: string; files: { path: string; text: string }[] }[];
}

// ---- DropInspection(元は modules/drops/inspect.sys.mts)
/** 見るための情報。manifest / schema / source を読んだだけで、何も実行していない */
export interface DropInspection {
  uuid: string;
  name: string; // 札(manifest の name)
  /** manifest の icon を xpi から読んだもの(data: URI)。読めなければ null */
  icon?: string | null;
  /** manifest の shots を xpi から読んだもの(data: URI)。読めなかったものは並ばない */
  shots?: { file: string; dataUri: string }[];
  registry: Registry;
  attestations: AttestationCheck[]; // registry の判
  manifest: DropManifest;
  deps: InspectedDep[];
  entries: {
    id: string;
    name: string;
    version: string;
    file: string;
    sha256: string;
    matches: string[]; // content.js が動くページ(actor.json の matches)
    chrome: boolean; // ブラウザの窓そのもの(browser.xhtml)にも効く(actor.json の includeChrome)
    webFrame: boolean; // view に <browser> を置ける = ページを読み込む窓(actor.json の webFrame)
    permissions: string[]; // (xpi の manifest に permissions があれば。いまの actor には無い)
    /** 入れる人に見せる行(actor.json の permissions。registry の build が abi の表から書く)。古い xpi は null */
    grants?: { name: string; ja: string }[] | null;
    /** 「宣言した以外のことはできない」と、組んだ側が押した印(actor.json の sandbox)。無ければ null */
    stamp?: { logic: string; permissions: Record<string, unknown> } | null;
    functions: string[]; // 親プロセスで呼べる関数(actor.json の methods)
    sources: { path: string; text: string }[]; // 書いたもの(source/)
    files: { path: string; text: string }[]; // 実際に実行される・読まれるもの(xpi の中の JS と JSON、source/ 以外)
  }[];
}

// ---- CatalogItem(元は modules/drops/catalog.sys.mts)
/** 棚の一件(registry の /index.json が返す形に、どの registry のものかを足したもの) */
export interface CatalogItem {
  uuid: string;
  name: string;
  note: string;
  /** 言葉ごとの一言(index.json に notes があれば)。無ければ空で、note を使う */
  notes: Record<string, string>;
  contact: string[];
  /** library(ほかの drop が使うもの)。棚には並べない */
  lib: boolean;
  /** 絵の URL(`<registry>/<uuid>/<file>`)。配る側が sha256 を照らしてから返す。無ければ null */
  icon: string | null;
  /** 絵の枚数(中身は「見る」で開いたときに xpi から読む) */
  shots: number;
  version: string | null;
  entries: { name?: string; version?: string; file?: string; size?: number }[];
  deps: { name?: string; version?: string }[];
  source: { repo?: string; commit?: string; commit_time?: string; path?: string } | null;
  /** registry の判が Rekor に載っている番号(registry が判を押していれば) */
  rekor: number | null;
  /** どの registry の棚か */
  registry: string;
}

// ---- DropStartupEntry(元は modules/drops/startup.sys.mts)
/** 起動時に一つ入れ直した結果(about:nora:drops の「入っている」が、これを行に出す) */
export interface DropStartupEntry {
  name: string;
  /** dep も file も全部通ったか */
  ok: boolean;
  /** かかった時間(ms) */
  ms: number;
  /** 転んだ理由。ok なら空 */
  error: string;
}

// ---- DropStartupReport(元は modules/drops/startup.sys.mts)
/** 起動時の入れ直し、ぜんぶ。console を読まなくても、画面がこれを見れば分かる */
export interface DropStartupReport {
  /** まだ入れ直している途中 */
  running: boolean;
  /** 全部でかかった時間(ms)。running のあいだは 0 */
  ms: number;
  entries: Record<string, DropStartupEntry>;
}
