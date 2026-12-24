// SPDX-License-Identifier: MPL-2.0
// 見本の棚。registry に届かない所で、頁の形を確かめるためのもの(撮る・人に見せる・試験)。
//
// pref `noraneko.drops.sample` を true にしたときだけ。頁の頭に「見本」と出る。
// ここで「入れる」「外す」を押しても、この頁の中の数が変わるだけで、何も落とさず、何も入らない。
//
//   about:nora:drops#sample            ふつうの棚
//   about:nora:drops#sample=empty      registry が何も返さない
//   about:nora:drops#sample=offline    registry に届かない
//   about:nora:drops#sample=mismatch   入れる前の照合で、file が合わない
//
// 並ぶものは noraneko-registry の drop.toml から写した(一言・宣言した行・版)。「見本:」で始まる二枚だけは作りもの。

import type { CatalogItem, DropInspection, DropStartupReport, DropsApi, InstalledDrop, Registry } from "./privileged.ts";

type Mode = "" | "empty" | "offline" | "mismatch";

const F3LIZ: Registry = {
  name: "f3liz",
  base: "https://dl.f3liz.casa/drop",
  identity: "https://github.com/f3liz-casa/noraneko-registry/.github/workflows/verify-and-sign.yml@refs/heads/main",
  issuer: "https://token.actions.githubusercontent.com",
};

interface Fixture {
  uuid: string;
  name: string;
  note: string;
  version: string;
  matches: string[];
  permissions: Record<string, unknown>;
  grants: { name: string; ja: string }[];
  signed?: boolean;
  ownJs?: boolean;
}

const FIX: Fixture[] = [
  {
    uuid: "812dbda7-0729-469e-8a9b-901a5047ccaa", name: "undo-closed-tab", version: "1.3.0",
    note: "閉じたタブを戻すボタンを、ツールバーに一つ",
    matches: ["chrome://browser/content/browser.xhtml"],
    permissions: { commands: ["restore-last-tab"] },
    grants: [{ name: "commands", ja: "ブラウザの、この命令を実行します: 閉じたタブを戻す" }],
  },
  {
    uuid: "ef4fa247-aeec-497c-8166-134af654cde9", name: "rename-tab", version: "2.3.0",
    note: "タブに自分の名前をつける(ダブルクリック、F2、または右クリック → 名前をつける)。名前はタブについて回るので、閉じて開き直しても戻ってくる",
    matches: ["chrome://browser/content/browser.xhtml"],
    permissions: { tabs: "read", tab_marks: true, tab_values: true, prompt: true, keys: ["F2"], menu: ["tabContextMenu"], chrome_style: true },
    grants: [
      { name: "tabs", ja: "開いているタブのこと(題・固定・音・選ばれているか)を読んで、開いた/閉じた/選ばれたを知ります" },
      { name: "tab_marks", ja: "タブに、この drop の目印を付けます(その目印で、タブの見た目を変えられます)" },
      { name: "tab_values", ja: "タブに、この drop の覚書を残します(閉じて開き直しても、そのタブに付いてきます)" },
      { name: "prompt", ja: "字を打つ小さな欄を出して、そのあいだキーボードの焦点を受け取ります" },
      { name: "keys", ja: "キーボードの F2 を、この drop が受け取ります" },
      { name: "menu", ja: "ブラウザのこの menu に、行を混ぜます: タブの右クリック" },
      { name: "chrome_style", ja: "自分が置いたもの以外の、ブラウザの見た目も変えます" },
    ],
  },
  {
    uuid: "71e1b258-533d-4424-abdb-7e77c5d5fdd9", name: "webpanel", version: "2.6.0",
    note: "ウェブページを、タブの横に置く(Floorp のパネルサイドバーの芯だけ。縦列のアイコン、今のタブを足す、幅を覚える)",
    matches: ["chrome://browser/content/browser.xhtml", "chrome://noraneko-settings/*"],
    permissions: { web_frame: true, browser_pages: ["bookmarks", "history", "downloads", "library"], chrome_style: true, current_url: true, prefs: ["floorp.panelSidebar.data", "floorp.panelSidebar.config"] },
    grants: [
      { name: "web_frame", ja: "ページを読み込む窓を、この drop が置いた場所に置きます" },
      { name: "browser_pages", ja: "ブラウザ自身のこのページを、置いた窓に読み込みます: ブックマーク、履歴、ダウンロード、ライブラリ" },
      { name: "chrome_style", ja: "自分が置いたもの以外の、ブラウザの見た目も変えます" },
      { name: "current_url", ja: "いま見ているタブの URL を知ります" },
      { name: "prefs", ja: "あなたの設定のうち、ここに挙げたものを読み書きします: floorp.panelSidebar.data、floorp.panelSidebar.config" },
    ],
  },
  {
    uuid: "fcb5ba30-981d-4953-b29e-36483f5d0281", name: "zen-mode", version: "1.3.0",
    note: "ブラウザの飾りを、ぜんぶ仕舞う(Accel+Alt+Z。上の端に触れているあいだだけ、戻ってくる)",
    matches: ["chrome://browser/content/browser.xhtml"],
    permissions: { chrome_style: true, keys: ["Accel+Alt+Z"], prefs: ["floorp.zenmode.enabled"] },
    grants: [
      { name: "chrome_style", ja: "自分が置いたもの以外の、ブラウザの見た目も変えます" },
      { name: "keys", ja: "キーボードの Accel+Alt+Z を、この drop が受け取ります" },
      { name: "prefs", ja: "あなたの設定のうち、ここに挙げたものを読み書きします: floorp.zenmode.enabled" },
    ],
  },
  {
    uuid: "543365a4-a09d-48fd-9411-4696220ab53b", name: "find-tabs", version: "1.4.0",
    note: "見失ったタブを探す二行を、タブの右クリックに。いま見ているタブへ(並びは変えず、視界だけが動く)と、音の鳴っているタブへ(押すたびに次へ回る)",
    matches: ["chrome://browser/content/browser.xhtml"],
    permissions: { commands: ["scroll-to-selected-tab", "show-playing-tab"], menu: ["tabContextMenu"] },
    grants: [
      { name: "commands", ja: "ブラウザの、この命令を実行します: 選んでいるタブが先頭に来るまで、タブ帯をスクロールする、音の鳴っているタブへ(押すたびに次へ回る)" },
      { name: "menu", ja: "ブラウザのこの menu に、行を混ぜます: タブの右クリック" },
    ],
  },
  {
    uuid: "229ecd53-123b-4d18-94b1-1b2ece7b347f", name: "workspaces", version: "1.3.0",
    note: "タブを束にして、切り替えて使う。束はタブについて回るので、閉じて開き直しても、別の窓に引っ張っても、その束のまま",
    matches: ["chrome://browser/content/browser.xhtml", "chrome://noraneko-settings/*"],
    permissions: { tabs: "write", tab_values: true, window_values: true, commands: ["open-new-tab"], menu: ["tabContextMenu"] },
    grants: [
      { name: "tabs", ja: "開いているタブのことを読んで、タブを選ぶ・仕舞う(タブ帯から隠す)・また見せることができます" },
      { name: "tab_values", ja: "タブに、この drop の覚書を残します(閉じて開き直しても、そのタブに付いてきます)" },
      { name: "window_values", ja: "この窓に、この drop の覚書を残します(窓を閉じて戻しても、その窓に付いてきます)" },
      { name: "commands", ja: "ブラウザの、この命令を実行します: 新しいタブ" },
      { name: "menu", ja: "ブラウザのこの menu に、行を混ぜます: タブの右クリック" },
    ],
  },
  {
    // 署名は通らないのに、自分で「宣言した以外はできない」の印を書いている一枚。頁は天井の約束をしてはいけない
    uuid: "00000000-0000-4000-8000-0000000c1a1d", name: "sample-claimed", version: "0.1.0",
    note: "見本: 印はあるが確かめられない一枚(sandbox の印を自分で書いている。署名は合わない)",
    matches: ["chrome://browser/content/browser.xhtml"],
    permissions: { current_url: true },
    grants: [{ name: "current_url", ja: "いま見ているタブの URL を知ります" }],
    signed: false,
  },
  {
    uuid: "00000000-0000-4000-8000-00000000a11e", name: "sample-unchecked", version: "0.1.0",
    note: "見本: 確認できない一枚(registry の署名が合わない。中身は新しいタブの左下に一行を足すだけ)",
    matches: ["about:newtab"],
    permissions: {},
    grants: [],
    signed: false,
    ownJs: true,
  },
];

const WIRING = `// 殻への配線だけ。決めるのは sandbox の中の Tsubaki
import { runTsubakiActor } from "@nora/std/actor";
runTsubakiActor(import.meta);
`;

function inspection(f: Fixture): DropInspection {
  const ok = f.signed !== false;
  const own = f.ownJs
    ? [{ path: "newtab/actor.ts", text: "// 見本\nexport function onLoad(doc: Document) {\n  const p = doc.createElement(\"p\");\n  p.textContent = \"from a drop\";\n  doc.body.append(p);\n}\n" }]
    : [{ path: `${f.name}/actor.ts`, text: WIRING }, { path: `${f.name}/ops/main.tsubaki`, text: "# 見本の中身\n(on :load (ask :url))\n" }];
  return {
    uuid: f.uuid,
    name: f.name,
    icon: null,
    shots: [],
    registry: F3LIZ,
    attestations: [ok
      ? { who: "registry", identity: F3LIZ.identity, issuer: F3LIZ.issuer, ok: true, rekorUrl: "https://search.sigstore.dev/?logIndex=0" }
      : { who: "registry", identity: F3LIZ.identity, issuer: F3LIZ.issuer, ok: false, reason: "registry の判(manifest.json.sigstore.json)が無い" }],
    manifest: { uuid: f.uuid, name: f.name, note: f.note, contact: ["gh/nyanrus"], source: { repo: "https://github.com/f3liz-casa/noraneko-registry", commit: "0123456789abcdef" }, entries: [] },
    deps: [],
    entries: [{
      id: `${f.name}@noraneko.app`,
      name: f.name,
      version: f.version,
      file: `${f.name}.xpi`,
      sha256: "0".repeat(64),
      matches: f.matches,
      chrome: f.matches.some((m) => m.startsWith("chrome://browser/")),
      webFrame: f.permissions.web_frame === true,
      permissions: [],
      functions: [],
      grants: f.ownJs ? null : f.grants,
      stamp: f.ownJs ? null : { logic: "tsubaki", permissions: f.permissions },
      sources: own,
      files: [{ path: "actor.json", text: JSON.stringify({ matches: f.matches }, null, 2) }],
    }],
  } as unknown as DropInspection;
}

export function sampleApi(mode: Mode): DropsApi {
  const installed: Record<string, InstalledDrop> = {
    [FIX[0].uuid]: { name: FIX[0].name, note: FIX[0].note, ids: [`${FIX[0].name}@noraneko.app`], versions: ["1.2.0"], registry: "f3liz" } as unknown as InstalledDrop,
  };
  const byId = (u: string) => FIX.find((f) => f.uuid === u.trim().toLowerCase());
  const catalog = (): CatalogItem[] =>
    FIX.map((f) => ({
      uuid: f.uuid, name: f.name, note: f.note, notes: {}, contact: ["gh/nyanrus"], lib: false, icon: null, shots: 0,
      version: f.version, entries: [], deps: [], source: null, rekor: f.signed === false ? null : 1, registry: "f3liz",
    }));
  return {
    listRegistries: () => [F3LIZ],
    addRegistry: () => { throw new Error("見本の棚では足せない"); },
    removeRegistry: () => {},
    parseUuid: (r) => r.trim().toLowerCase(),
    inspectDrop: async (u) => {
      const f = byId(u);
      if (!f) throw new Error(`見本の棚に無い: ${u}`);
      return inspection(f);
    },
    verifyDrop: async (d) =>
      mode === "mismatch"
        ? { ok: false, checked: 3, bad: [`${d.name}.xpi`] }
        : { ok: true, checked: 3, bad: [] },
    installDrop: async (d) => {
      installed[d.uuid] = { name: d.name, note: d.manifest.note, ids: [d.entries[0].id], versions: [d.entries[0].version], registry: d.registry.name } as unknown as InstalledDrop;
      return [d.entries[0].id];
    },
    removeDrop: async (u) => { delete installed[u]; },
    listDrops: () => ({ ...installed }),
    listCatalog: async () => {
      if (mode === "offline") return { items: [], failed: [{ registry: "f3liz", reason: "NetworkError when attempting to fetch resource." }] };
      if (mode === "empty") return { items: [], failed: [] };
      return { items: catalog(), failed: [] };
    },
    getStartupReport: (): DropStartupReport => ({
      running: false,
      ms: 412,
      entries: { [FIX[0].uuid]: { name: FIX[0].name, ok: true, ms: 180, error: "" } },
    } as unknown as DropStartupReport),
  };
}
