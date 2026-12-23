// SPDX-License-Identifier: MPL-2.0
// 新しいタブの形。色と文字組みと部品は nora-ui(docs/decisions/0009)。ページの色は卵。

export const css = `
/* 地は根(html)に。窓いっぱいに広がる。壁紙は窓に貼って、巻いても動かさない */
html { transition: background-color 1.2s; background-size: cover; background-position: center;
  background-repeat: no-repeat; background-attachment: fixed; }
body { background: transparent; }
/* 札と入力欄の地は、いまの紙から作る(光で紙が暖かくなれば、札も同じ系統に) */
:root { --card: light-dark(color-mix(in srgb, var(--paper) 40%, #ffffff), color-mix(in srgb, var(--paper) 90%, #e3e1da)); }
.nt { max-width: 56rem; margin: 0 auto; padding: 2.4rem 1.5rem 3rem; }

.nt-head { display: flex; align-items: center; gap: 0.8rem; flex-wrap: wrap; margin-bottom: 1.4rem; }
.nt-sun { width: 0.9rem; height: 0.9rem; border-radius: 50%; flex: none; background: var(--page-ink); }
.nt-sun.nu-tint-fuji { background: var(--fuji-ink); }
.nt-sun.nu-tint-tamago { background: var(--tamago-ink); }
.nt-sun.nu-tint-sora { background: var(--sora-ink); }
.nt-sun.nu-tint-momo { background: var(--momo-ink); }
.nt-head h1 { font-size: 1.7rem; }
.nt-when { color: var(--muted); font-size: 0.92rem; font-variant-numeric: tabular-nums; }
.nt-gear { margin-inline-start: auto; }

.nt-search { display: flex; gap: 0.5rem; background: var(--card); border-radius: var(--r-out); padding: 0.4rem 0.4rem 0.4rem 0.9rem; margin-bottom: 2rem; }
.nt-search input { flex: 1; font: inherit; font-size: 1.05rem; border: 0; background: transparent; color: var(--ink); padding: 0.4rem 0; }
.nt-search input:focus { outline: none; }
.nt-search:focus-within { outline: 2px solid var(--ok-ink); outline-offset: 2px; }

.nt-sec { margin-bottom: 2rem; }
.nt-sec-head { display: flex; align-items: center; gap: 0.6rem; margin-bottom: 0.5rem; }
.nt-sec-head h2 { font-size: 1rem; }
.nt-sec-head .nu-btn { margin-inline-start: auto; }

/* 行き先: 札は塗りだけ。名前だけは札の中で中央(一語なので) */
.nt-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(7.5rem, 1fr)); gap: 0.7rem; }
.nt-site { position: relative; background: var(--card); border-radius: var(--r-out); min-height: 5.6rem; }
.nt-site-link { display: flex; flex-direction: column; align-items: center; gap: 0.4rem; padding: 1rem 0.5rem 0.8rem;
  color: var(--ink); text-decoration: none; text-align: center; border-radius: var(--r-out); }
.nt-site-link:hover { background: var(--page); text-decoration: none; }
.nt-site-name { font-size: 0.84rem; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; letter-spacing: 0; }
.nt-site .nu-tile { width: 2rem; height: 2rem; }
.nt-pinned { position: absolute; top: 0.35rem; inset-inline-start: 0.55rem; font-size: 0.72rem; font-weight: var(--bold); color: var(--accent-ink); }
.nt-pin { position: absolute; top: 0.25rem; inset-inline-end: 0.3rem; font: inherit; font-size: 0.72rem; border: 0; border-radius: var(--r-in);
  background: var(--paper); color: var(--muted); padding: 0.1rem 0.45rem; cursor: pointer; opacity: 0; }
.nt-site:hover .nt-pin, .nt-pin:focus-visible { opacity: 1; }
.nt-skel { display: block; }
/* 見出しの字にかからないように、札の右寄りに */
.nt-cat { position: absolute; width: 3.4rem; top: -1.38rem; inset-inline-end: 0.55rem; color: var(--ink); pointer-events: none; }
.nt-cat-face { paint-order: stroke; }

.nt-add { display: flex; gap: 0.5rem; flex-wrap: wrap; margin-bottom: 0.8rem; }
.nt-add input, .nt-panel input[type=file], .nt-panel textarea, .nt-note { font: inherit; font-size: 0.95rem; border: 0; border-radius: var(--r-in);
  background: var(--card); color: var(--ink); padding: 0.5rem 0.7rem; }
.nt-add input { flex: 1 1 10rem; }

.nt-recent { background: var(--card); border-radius: var(--r-out); padding: 0.5rem 0.6rem; display: flex; flex-direction: column; }
.nt-recent-row { display: flex; align-items: center; gap: 0.7rem; padding: 0.4rem 0.5rem; border-radius: var(--r-in); color: var(--ink); text-decoration: none; }
.nt-recent-row:hover { background: var(--paper); text-decoration: none; }
.nt-recent-title { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 0.92rem; }
.nt-recent-when { color: var(--muted); font-size: 0.8rem; flex: none; }

.nt-note { width: 100%; box-sizing: border-box; resize: vertical; line-height: 1.75; }
.nt-foot { color: var(--muted); font-size: 0.8rem; }

/* 壁紙のときは、まとまりを紙に載せて読めるように(暗い膜やグラデーションは使わない) */
body.has-bg .nt-head, body.has-bg .nt-sec-head { background: var(--card); border-radius: var(--r-in); padding: 0.4rem 0.8rem; }
body.has-bg .nt-foot { display: inline-block; background: var(--card); border-radius: var(--r-in); padding: 0.2rem 0.6rem; }

/* 歯車の板 */
.nt-panel { position: fixed; top: 0; right: 0; bottom: 0; width: min(22rem, 100%); background: var(--card); padding: 1.2rem;
  box-sizing: border-box; overflow-y: auto; transform: translateX(100%); transition: transform 0.2s; z-index: 10; }
.nt-panel[data-open="true"] { transform: none; }
.nt-panel[data-open="false"] { visibility: hidden; }
.nt-panel-head { display: flex; align-items: center; margin-bottom: 0.8rem; }
.nt-panel-head h2 { font-size: 1rem; flex: 1; }
.nt-tabs { display: flex; gap: 0.3rem; margin-bottom: 1rem; }
.nt-tabs button { font: inherit; font-size: 0.9rem; border: 0; border-radius: var(--r-in); padding: 0.35rem 0.8rem; background: transparent; color: var(--muted); cursor: pointer; }
.nt-tabs button[aria-selected="true"] { background: var(--page); color: var(--page-ink); font-weight: var(--bold); }
.nt-check { display: flex; align-items: center; gap: 0.6rem; margin: 0.5rem 0; cursor: pointer; }
.nt-check input { width: 1.1rem; height: 1.1rem; accent-color: var(--page-ink); }
.nt-label { display: block; font-size: 0.86rem; color: var(--muted); margin: 0.9rem 0 0.3rem; }
.nt-panel textarea { width: 100%; box-sizing: border-box; background: var(--paper); }
.nt-panel input[type=file] { background: var(--paper); max-width: 100%; }
.nt-row { display: flex; gap: 0.5rem; margin: 0.8rem 0; }
.nt-thumbs { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.5rem; }
.nt-thumb img { width: 100%; height: 4.5rem; object-fit: cover; display: block; border-radius: var(--r-in); }
`;

export function mountStyles(): void {
  if (document.getElementById("nora-newtab-css")) return;
  const el = document.createElement("style");
  el.id = "nora-newtab-css";
  el.textContent = css;
  document.head.appendChild(el);
}
