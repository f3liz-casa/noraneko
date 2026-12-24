// SPDX-License-Identifier: MPL-2.0
// noraneko の内蔵ページが共通に読む、色と文字組みと形。
//
// 決まり(docs/decisions/0009)は「伝わるデザイン」(tsutawarudesign.com)から:
//
//   色      一枚のページに 4 色まで: 紙(背景)・墨(文字)・ページの色・強調(桃)。
//           赤と緑で意味を分けない。うまくいった = 水色と ✓ の絵、気をつけて = 桃と ! の絵、知らせ(新しい版など)= ページの色と ↑ の絵(ICON)。言葉も必ず添える。
//           背景はほぼ無彩色。色の地が欲しいときは灰色(「裏」がそれ)。
//   文字組み 日本語は行間 1.75・字間 0.04em。英語と pref の名前は字間 0。左揃え。語の途中で切らない。
//   形      まとまりは薄い塗りと余白で。枠線・罫線・影は使わない。角丸は外 12px・内 8px の二つ。
//
// 書体は BIZ UDPゴシック を同梱する(fonts/、OFL。mountUi が読み込む)。
//
// 六色(サイト noraneko.f3liz.casa と同じ)は、ページの色と、見分けるため(Drops の札の頭文字など)にだけ使う。

export type PageName = "settings" | "drops" | "newtab" | "about";

/** ページの色。一枚に一つ */
export const PAGE_TINT: Record<PageName, Tint> = {
  settings: "sora",
  drops: "wakaba",
  newtab: "tamago",
  about: "fuji",
};

export const TINTS = ["sakura", "tamago", "sora", "wakaba", "fuji", "momo"] as const;
export type Tint = (typeof TINTS)[number];

/** 名前から六色の一つを決める(絵の無い札の頭文字に) */
export function tintOf(name: string): Tint {
  let n = 0;
  for (let i = 0; i < name.length; i++) n = (n + name.charCodeAt(i)) % TINTS.length;
  return TINTS[n];
}

// [地, 字] の組。light / dark
const TINT_VALUES: Record<Tint, [string, string, string, string]> = {
  sakura: ["#fce4ea", "#9c4159", "#3a2a30", "#f0a9bc"],
  tamago: ["#fdf0cc", "#7f5e0c", "#383021", "#ecd07a"],
  sora: ["#dfeaf8", "#3d6491", "#262f3b", "#a4c4ea"],
  wakaba: ["#dcf0e2", "#2f7150", "#24332a", "#9dd6b3"],
  fuji: ["#e7e3f6", "#5b4e94", "#2c2839", "#bcb0e8"],
  momo: ["#fde4dc", "#a24f38", "#3a2a25", "#eba992"],
};

const tintVars = TINTS.map((t) => {
  const [bl, il, bd, id] = TINT_VALUES[t];
  return `--${t}: light-dark(${bl}, ${bd}); --${t}-ink: light-dark(${il}, ${id});`;
}).join("\n  ");

const pageRules = (Object.entries(PAGE_TINT) as [PageName, Tint][])
  .map(([p, t]) => `:root[data-page="${p}"] { --page: var(--${t}); --page-ink: var(--${t}-ink); }`)
  .join("\n");

const tintClasses = TINTS.map((t) => `.nu-tint-${t} { background: var(--${t}); color: var(--${t}-ink); }`).join("\n");

/**
 * 印の絵(✓ と !)。字の「✓」「!」は書体ごとに形も太さも違い、BIZ UDPゴシック では小さく沈んでいた。
 * 絵にして、色は字の色(currentColor)をそのまま使う ── 意味は今までどおり、色だけに頼らない:
 * うまくいった = 丸の中の ✓、気をつけて = 三角の中の !。どちらも言葉を必ず添える。
 *
 * 使いかた: 印を出したい要素の ::before に `${ICON}` を書き、`--nu-icon` で絵を選ぶ。
 */
const svg = (d: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'><path fill-rule='evenodd' d='${d}'/></svg>`)}")`;
export const ICON_OK = svg(
  "M8 .5a7.5 7.5 0 1 1 0 15 7.5 7.5 0 0 1 0-15Zm3.53 4.72a.9.9 0 0 0-1.27 0L7 8.48 5.74 7.22a.9.9 0 1 0-1.27 1.27l1.9 1.9a.9.9 0 0 0 1.27 0l3.9-3.9a.9.9 0 0 0 0-1.27Z",
);
export const ICON_CAUTION = svg(
  "M8 .9c.52 0 1 .28 1.26.73l6.3 10.94c.56.97-.14 2.18-1.26 2.18H1.7c-1.12 0-1.82-1.21-1.26-2.18L6.74 1.63C7 1.18 7.48.9 8 .9Zm-.95 4.3.25 5.1h1.4l.25-5.1Zm.95 6.15a.95.95 0 1 0 0 1.9.95.95 0 0 0 0-1.9Z",
);
/** 新しい版がある、のような知らせ(危険ではない)。丸の中の上向きの矢 */
export const ICON_NEWS = svg(
  "M8 .5a7.5 7.5 0 1 1 0 15 7.5 7.5 0 0 1 0-15Zm0 3.6a.9.9 0 0 0-.64.26L4.6 7.12a.9.9 0 1 0 1.27 1.27L7.1 7.16v4.04a.9.9 0 0 0 1.8 0V7.16l1.23 1.23a.9.9 0 1 0 1.27-1.27L8.64 4.36A.9.9 0 0 0 8 4.1Z",
);
/** ::before に書く形。大きさは字に合わせる(1.05em)。字が無い印(絵だけ)は .bare で隙間を消す */
export const ICON = `content: ""; display: inline-block; flex: none; width: 1.05em; height: 1.05em; margin-inline-end: 0.32em;
  vertical-align: -0.17em; background: currentColor;
  -webkit-mask: var(--nu-icon) center / contain no-repeat; mask: var(--nu-icon) center / contain no-repeat;`;

export const css = `
:root {
  color-scheme: light dark;
  /* 背景・文字。真っ黒・真っ白を避ける */
  --paper: light-dark(#f6f4ef, #1b1c20);
  --card: light-dark(#fffdf9, #24262c);
  --ink: light-dark(#23262d, #e3e1da);
  --muted: light-dark(#646977, #a2a6ae);
  --line: light-dark(#e2ddd2, #383b44);
  --ura: light-dark(#e9e7e2, #2e3036);
  --code: light-dark(#4a5268, #c3c7d1);
  --code-bg: light-dark(#efece5, #2b2e35);
  ${tintVars}
  /* 強調は一つ: 桃(オレンジ寄り)。うまくいった印は水色 */
  --accent: var(--momo);
  --accent-ink: var(--momo-ink);
  --ok-ink: var(--sora-ink);
  --page: var(--sora);
  --page-ink: var(--sora-ink);
  --r-out: 12px;
  --r-in: 8px;
  --bold: 700;
  /* 同梱の BIZ UDPゴシック を和文に。英字は Segoe UI があればそれ(無い OS では BIZ UDPゴシック の英字) */
  --font: "Segoe UI", "BIZ UDPGothic", "Hiragino Sans", "Noto Sans CJK JP", "Noto Sans JP", system-ui, sans-serif;
  --mono: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
}
@media (prefers-color-scheme: dark) { :root { --bold: 600; } }
${pageRules}

html, body { margin: 0; background: var(--paper); color: var(--ink); }
body { font: 15px/1.75 var(--font); line-break: strict; text-align: start; }
:lang(ja) body, body:lang(ja) { letter-spacing: 0.04em; }
h1, h2, h3 { font-weight: var(--bold); line-height: 1.35; margin: 0; letter-spacing: 0.02em; }
a { color: var(--ok-ink); text-decoration: none; }
a:hover { text-decoration: underline; }
code, kbd, pre, .nu-latin { font-family: var(--mono); letter-spacing: 0; }
:focus-visible { outline: 2px solid var(--ok-ink); outline-offset: 2px; }
@media (prefers-reduced-motion: reduce) { * { transition: none !important; animation: none !important; } }

/* 頁: 頭(題は左上、裏を見るは右上。どの頁も同じ場所) */
.nu-page { max-width: 64rem; margin: 0 auto; padding: 2.5rem 1.5rem 4rem; }
.nu-head { display: flex; align-items: center; gap: 0.8rem; flex-wrap: wrap; margin-bottom: 1.6rem; }
.nu-head .nu-mark-page { width: 0.8rem; height: 0.8rem; border-radius: 50%; background: var(--page-ink); flex: none; }
.nu-head h1 { font-size: 1.6rem; }
.nu-head .nu-sub { color: var(--muted); font-size: 0.9rem; }
.nu-head .nu-end { margin-inline-start: auto; display: flex; gap: 0.6rem; align-items: center; }

/* レールと一枚 */
.nu-frame { display: grid; grid-template-columns: 12rem minmax(0, 1fr); gap: 2rem; align-items: start; }
.nu-rail { display: flex; flex-direction: column; gap: 0.15rem; position: sticky; top: 1.5rem;
  max-height: calc(100vh - 3rem); overflow-y: auto; scrollbar-width: thin; }
.nu-rail .nu-rail-sub { margin: 0 0 0.4rem 0.8rem; display: flex; flex-direction: column; gap: 0.1rem; }
.nu-rail-item { display: flex; align-items: center; gap: 0.5rem; width: 100%; text-align: start; background: none;
  border: 0; border-radius: var(--r-in); padding: 0.45rem 0.7rem; cursor: pointer; color: var(--ink);
  font: inherit; font-size: 0.93rem; text-decoration: none; }
.nu-rail-item:hover { background: var(--card); text-decoration: none; }
.nu-rail-item[aria-current] { background: var(--page); color: var(--page-ink); font-weight: var(--bold); }
/* 塗るのは、いちばん下の段の「いまの場所」だけ。上の段は、下が塗られるので字だけ */
.nu-rail-item[aria-current]:has(+ .nu-rail-sub) { background: none; color: var(--ink); }
.nu-rail-sub .nu-rail-item[aria-current]:has(+ .nu-rail-sub) { color: var(--page-ink); }
/* 節の中(三段目)は、右の一枚の小さな地図。画面に見えているまとまりが、ひと続きの紙になる */
.nu-rail .nu-rail-d2 { margin-block: 0 0.6rem; margin-inline-start: 0.5rem; gap: 0; }
.nu-rail-d2 .nu-rail-item { font-size: 0.82rem; line-height: 1.4; padding: 0.32rem 0.6rem; color: var(--muted);
  transition: background-color 0.18s, color 0.18s; }
.nu-rail-d2 .nu-rail-item[data-seen] { background: var(--page); color: var(--page-ink); font-weight: inherit; }
.nu-rail-d2 .nu-rail-item[data-seen] + [data-seen] { border-start-start-radius: 0; border-start-end-radius: 0; }
.nu-rail-d2 .nu-rail-item[data-seen]:has(+ [data-seen]) { border-end-start-radius: 0; border-end-end-radius: 0; }
.nu-icon { width: 1em; height: 1em; flex: none; -moz-context-properties: fill, fill-opacity, stroke; fill: currentColor; stroke: currentColor; }
.nu-rail-label { flex: 1; word-break: keep-all; overflow-wrap: anywhere; }
.nu-rail-item .nu-n { color: var(--muted); font-size: 0.8rem; font-variant-numeric: tabular-nums; }
@media (max-width: 46rem) {
  .nu-frame { grid-template-columns: minmax(0, 1fr); gap: 1rem; }
  .nu-rail { flex-direction: row; flex-wrap: wrap; position: static; }
  .nu-rail .nu-rail-sub { flex-direction: row; flex-wrap: wrap; margin: 0; }
  .nu-rail-item { width: auto; }
  /* 狭いと一覧は横に並ぶので、節の中のまとまり(三段目)は出さない。節の中は巻いて読む */
  .nu-rail .nu-rail-d2 { display: none; }
}

/* まとまり: 薄い塗りと余白だけ。項目の間は、見出しと本文の間より広く */
.nu-group { background: var(--card); border-radius: var(--r-out); padding: 1rem 1.3rem 0.8rem; margin-bottom: 1.6rem; }
.nu-group > h2 { font-size: 1.02rem; margin-bottom: 0.2rem; }
.nu-group > .nu-hint { margin: 0 0 0.4rem; color: var(--muted); font-size: 0.88rem; }
.nu-row { display: flex; gap: 1rem; align-items: flex-start; padding: 0.6rem 0; }
.nu-row .nu-text { flex: 1; display: flex; flex-direction: column; gap: 0.1rem; }
.nu-row .nu-label { font-weight: var(--bold); }
.nu-row .nu-desc { color: var(--muted); font-size: 0.88rem; }
.nu-key { display: none; align-self: flex-start; margin-top: 0.25rem; font-size: 0.78rem; color: var(--code);
  background: var(--code-bg); padding: 0.05rem 0.45rem; border-radius: var(--r-in); overflow-wrap: anywhere; }

/* 裏: 押すと、どの頁でも pref の名前と開発者向けのまとまりが出る。地は灰色 */
.nu-ura-only { display: none; }
:root[data-ura="on"] .nu-key { display: inline-block; }
:root[data-ura="on"] .nu-ura-only { display: block; }
.nu-group.nu-ura-only { background: var(--ura); }

/* 切り替え(role=switch) */
.nu-switch { flex: none; position: relative; width: 2.4rem; height: 1.4rem; border-radius: 999px; border: 0;
  background: var(--line); cursor: pointer; padding: 0; margin-top: 0.15rem; }
.nu-switch::after { content: ""; position: absolute; top: 0.15rem; left: 0.15rem; width: 1.1rem; height: 1.1rem;
  border-radius: 50%; background: var(--card); transition: left 0.15s; }
.nu-switch[aria-checked="true"], .nu-switch[data-on="true"] { background: var(--page-ink); }
.nu-switch[aria-checked="true"]::after, .nu-switch[data-on="true"]::after { left: 1.15rem; }
.nu-switch:disabled { opacity: 0.45; cursor: default; }

/* 裏を見る(頭の右上) */
.nu-ura-toggle { display: inline-flex; align-items: center; gap: 0.5rem; font: inherit; font-size: 0.86rem;
  color: var(--muted); background: var(--card); border: 0; border-radius: 999px; padding: 0.3rem 0.4rem 0.3rem 0.9rem;
  cursor: pointer; }
.nu-ura-toggle .nu-switch { margin: 0; width: 2rem; height: 1.15rem; pointer-events: none; }
.nu-ura-toggle .nu-switch::after { width: 0.85rem; height: 0.85rem; }
.nu-ura-toggle .nu-switch[data-on="true"]::after { left: 1rem; }

/* 印。色だけに頼らない: いつも形と言葉と一緒 */
.nu-mark { font-size: 0.84rem; font-weight: var(--bold); }
.nu-mark.ok { color: var(--ok-ink); }
.nu-mark.ok { --nu-icon: ${ICON_OK}; }
.nu-mark.ok::before, .nu-mark.caution::before, .nu-mark.news::before, .nu-caution::before { ${ICON} }
.nu-mark.news { color: var(--page-ink); --nu-icon: ${ICON_NEWS}; }
.nu-mark.bare::before { margin-inline-end: 0; }
.nu-mark.caution { color: var(--accent-ink); }
.nu-mark.caution, .nu-caution { --nu-icon: ${ICON_CAUTION}; }
.nu-caution { background: var(--accent); color: var(--accent-ink); border-radius: var(--r-in); padding: 0.7rem 0.9rem; font-size: 0.9rem; }

/* ボタン。主はページの色の塗り(濃い塗りや強いコントラストは避ける) */
.nu-btn { font: inherit; font-size: 0.9rem; padding: 0.45rem 1rem; border-radius: var(--r-in); border: 0;
  background: var(--paper); color: var(--ink); cursor: pointer; }
.nu-btn:hover:not(:disabled) { color: var(--page-ink); }
.nu-btn.primary { background: var(--page); color: var(--page-ink); font-weight: var(--bold); }
.nu-btn.caution { background: var(--accent); color: var(--accent-ink); font-weight: var(--bold); }
.nu-btn.quiet { background: transparent; color: var(--muted); }
.nu-btn:disabled { opacity: 0.45; cursor: default; }
.nu-link { background: none; border: 0; padding: 0; font: inherit; color: var(--ok-ink); cursor: pointer; }
.nu-link:hover { text-decoration: underline; }

.nu-msg { margin: 0.6rem 0; color: var(--muted); font-size: 0.88rem; }
.nu-tile { display: inline-flex; align-items: center; justify-content: center; width: 2.1rem; height: 2.1rem;
  border-radius: var(--r-in); font-weight: var(--bold); text-transform: uppercase; letter-spacing: 0; flex: none; }
${tintClasses}
`;

/**
 * 同梱の書体(BIZ UDPゴシック)。fonts/ が chrome://noraneko-fonts/content/ に張られる(tools/lib/defines.rb)。
 * 字の範囲ごとに分かれた woff2 なので、頁が使う字の file だけが読まれる
 */
export const FONT_CSS = "chrome://noraneko-fonts/content/biz-udpgothic.css";

/** 一度だけ <style> と書体を置き、ページの色を決める */
export function mountUi(page: PageName): void {
  const root = document.documentElement;
  root.dataset.page = page;
  if (document.getElementById("nora-ui-css")) return;
  const font = document.createElement("link");
  font.rel = "stylesheet";
  font.href = FONT_CSS;
  font.id = "nora-ui-font";
  document.head.prepend(font);
  const el = document.createElement("style");
  el.id = "nora-ui-css";
  el.textContent = css;
  document.head.prepend(el);
}
