// SPDX-License-Identifier: MPL-2.0
// 設定と Drops の頁が使う形(Drops の棚・一枚の頁と奥・入れる前の紙、設定の中の Firefox の部品)。色・文字組み・部品は nora-ui(tokens.ts)。
// 決まりは docs/decisions/0009: 一枚に 4 色、赤と緑で意味を分けない(✓ と ! の絵と言葉。絵は nora-ui の ICON)、
// まとまりは薄い塗りと余白(枠線・罫線・影は使わない)、角丸は var(--r-out) と var(--r-in) の二つ。
//
// 裏の一枚(DropSheet / Summary / Files / Registries)はまだ古い class 名のままなので、ここで同じ決まりに寄せる。

import { ICON, ICON_CAUTION, ICON_OK } from "@nora/shared/nora-ui/tokens.ts";

export const css = `
.panel { min-height: 20rem; }
.crumb { margin: 0 0 0.8rem; }
.drops-sub { font-size: 1rem; margin: 1.6rem 0 0.2rem; }

.drop-input { display: flex; gap: 0.5rem; align-items: stretch; margin: 0.4rem 0 1rem; }
input, select { font: inherit; font-size: 1rem; padding: 0.55rem 0.8rem; border-radius: var(--r-in);
  border: 0; background: var(--card); color: var(--ink); }
input::placeholder { color: var(--muted); }
.drop-input input { flex: 1; }

/* 頭の一言。棚・入っている・配ってくれる所の、それぞれ最初の一行 */
.lead { margin: 0 0 0.8rem; font-size: 0.98rem; max-width: 46rem; }
.sample-note { margin: 0 0 1rem; padding: 0.55rem 0.9rem; border-radius: var(--r-in); background: var(--page); color: var(--page-ink); font-size: 0.88rem; font-weight: var(--bold); }
/* 札の名前(rename-tab など)は正体。ふだんは名前の頭で足りるので、裏を見るときだけ */
:root:not([data-ura="on"]) .slug { display: none; }
.slug { font-family: var(--mono); letter-spacing: 0; font-size: 0.76rem; color: var(--muted); }
.empty { padding: 1.6rem 1.2rem; border-radius: var(--r-out); background: var(--card); margin: 0.6rem 0 1.2rem; }
.empty-head { margin: 0 0 0.3rem; font-weight: var(--bold); }
.empty .nu-desc { margin: 0; }
.nu-caution.away { display: grid; gap: 0.4rem; justify-items: start; margin: 0.4rem 0 1rem; }
.nu-caution.away::before { display: none; }
.nu-caution.away p:first-child { --nu-icon: ${ICON_CAUTION}; }
.nu-caution.away p { margin: 0; }
.nu-caution.away p:first-child::before { ${ICON} }
.nu-caution.away .why summary { cursor: pointer; font-family: var(--font); font-size: 0.84rem; }
.nu-caution.away .why { font-family: var(--mono); letter-spacing: 0; font-size: 0.78rem; opacity: 0.85; overflow-wrap: anywhere; }

/* 棚: 一件が一枚の札(塗りだけ)。名前は一言の頭、札(name)は小さく正体として */
.shelf { list-style: none; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(16rem, 1fr)); gap: 0.8rem; margin: 0.6rem 0 1.4rem; }
.tile-card { width: 100%; height: 100%; display: grid; grid-template-columns: auto minmax(0, 1fr); grid-template-rows: auto 1fr auto;
  gap: 0.2rem 0.9rem; text-align: start; background: var(--card); border: 0; border-radius: var(--r-out); padding: 1rem 1.05rem 0.85rem;
  cursor: pointer; color: var(--ink); font: inherit; }
.tile-card:hover, .tile-card:focus-visible { background: var(--page); }
.tile-card .nu-tile { grid-row: 1 / 3; }
.tile-card .name { font-weight: var(--bold); line-height: 1.45; letter-spacing: 0.01em;
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.tile-card .desc { color: var(--muted); font-size: 0.84rem; line-height: 1.55; align-self: start;
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.tile-card .foot { grid-column: 1 / -1; display: flex; align-items: center; gap: 0.6rem; flex-wrap: wrap; margin-top: 0.55rem; }
.tile-card .checked { font-size: 0.8rem; color: var(--muted); }
.tile-card .checked { --nu-icon: ${ICON_OK}; }
.tile-card .checked::before { ${ICON} }

/* 入っている: 一行に一つ。名前を押すと、その一枚の頁へ */
.have-list { list-style: none; padding: 0; margin: 0.6rem 0 1.4rem; display: grid; gap: 0.5rem; }
.have-row { display: flex; gap: 0.9rem; align-items: center; padding: 0.75rem 0.9rem; border-radius: var(--r-out); background: var(--card); }
.have-text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 0.15rem; }
.have-name { font-weight: var(--bold); text-align: start; padding: 0; color: var(--ink); }
.have-sub { display: flex; gap: 0.6rem; align-items: baseline; flex-wrap: wrap; font-size: 0.84rem; }

/* 配ってくれる所 */
.reg-list { list-style: none; padding: 0; margin: 0.6rem 0 1rem; display: grid; gap: 0.5rem; }
.reg-row { display: flex; gap: 0.9rem; align-items: center; padding: 0.75rem 0.9rem; border-radius: var(--r-out); background: var(--card); }
.reg-text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 0.15rem; }
.reg-name { font-weight: var(--bold); }
.reg-form { display: grid; gap: 0.5rem; max-width: 34rem; }

/* 一枚の頁: 頭(これは)→ ボタン → 入れると → 戻すときは → どこから */
.drop-head { display: flex; gap: 1.1rem; align-items: flex-start; }
.drop-head .nu-tile { font-size: 2rem; border-radius: var(--r-out); flex: none; }
.drop-title { min-width: 0; }
.drop-title h2 { margin: 0.1rem 0 0.35rem; font-size: 1.45rem; line-height: 1.4; letter-spacing: 0.01em; text-wrap: balance; word-break: auto-phrase; }
.drop-rest { margin: 0 0 0.5rem; color: var(--muted); font-size: 0.92rem; max-width: 40rem; }
.drop-meta { margin: 0; display: flex; align-items: center; gap: 0.7rem; flex-wrap: wrap; font-size: 0.86rem; }
.drop-actions { display: flex; gap: 0.6rem; align-items: center; flex-wrap: wrap; margin: 1.2rem 0 0.8rem; }
.nu-btn.big { font-size: 1rem; padding: 0.62rem 1.5rem; }
.drop-shots { display: flex; gap: 0.7rem; overflow-x: auto; margin: 1.2rem 0 0.4rem; padding-bottom: 0.4rem; }
.drop-shots img { max-height: 17rem; border-radius: var(--r-in); }
.drop .nu-caution { margin: 0.6rem 0 0; max-width: 46rem; }
.drop-foot { color: var(--muted); font-size: 0.82rem; margin-top: 1.6rem; max-width: 46rem; }

/* 三つの段。左に「入れると」「戻すときは」「どこから」を、書き込みのように */
.act { display: grid; grid-template-columns: 7.5rem minmax(0, 1fr); gap: 0.4rem 1.2rem; margin-top: 1.6rem; }
.act-k { margin: 0; font-size: 1rem; font-weight: var(--bold); color: var(--page-ink); padding-top: 0.15rem; }
.act-v > p { margin: 0 0 0.4rem; max-width: 44rem; }
.act-v > p:last-child { margin-bottom: 0; }
.when { display: grid; grid-template-columns: 14rem minmax(0, 1fr); gap: 1rem 1.4rem; align-items: start; }
@media (max-width: 52rem) {
  .act { grid-template-columns: minmax(0, 1fr); }
  .when { grid-template-columns: minmax(0, 1fr); }
  .wmap { max-width: 18rem; }
}

/* 窓の絵。灯っているところが、入れると変わるところ */
.wmap { margin: 0; padding: 0.8rem; border-radius: var(--r-out); background: var(--card); }
.wmap svg { display: block; width: 100%; height: auto; }
.wm-frame { fill: var(--paper); }
.wm-frame.on { stroke: var(--page-ink); stroke-width: 2; }
.wm-frame.looks { stroke: var(--accent-ink); stroke-width: 2; stroke-dasharray: 5 4; }
.wm-off { fill: var(--line); }
.wm-lit { fill: var(--page); stroke: var(--page-ink); stroke-width: 1.5; }
.wm-menu rect { fill: var(--card); stroke: var(--page-ink); stroke-width: 1.5; }
.wm-menu line { stroke: var(--line); stroke-width: 3; stroke-linecap: round; }
.wm-menu line.wm-new { stroke: var(--page-ink); }
.wmap figcaption { margin-top: 0.6rem; font-size: 0.84rem; }
.wm-legend { list-style: none; padding: 0; margin: 0 0 0.4rem; display: flex; flex-wrap: wrap; gap: 0.3rem 0.8rem; font-weight: var(--bold); }
.wm-legend li::before { content: ""; display: inline-block; width: 0.6rem; height: 0.6rem; border-radius: 3px; margin-inline-end: 0.35rem;
  background: var(--page); outline: 1.5px solid var(--page-ink); outline-offset: -1.5px; vertical-align: 0; }
.wm-keys { margin: 0 0 0.4rem; display: flex; flex-wrap: wrap; gap: 0.3rem; align-items: center; }
kbd { font-family: var(--mono); letter-spacing: 0; font-size: 0.78rem; padding: 0.08rem 0.45rem; border-radius: 6px; background: var(--page); color: var(--page-ink); }
.wm-note { margin: 0; color: var(--muted); font-size: 0.76rem; }

/* できるようになること */
.can-head { margin: 0 0 0.4rem; }
.can-list { margin: 0 0 0.6rem; padding-inline-start: 1.2rem; display: grid; gap: 0.3rem; font-size: 0.92rem; line-height: 1.6; }
.can .nu-desc { margin: 0 0 0.5rem; font-size: 0.84rem; }
.can-sub { margin: 0.4rem 0 0.3rem; font-size: 0.84rem; color: var(--muted); }

/* 入れる前の、もう一度 */
.spin { display: inline-block; width: 0.8em; height: 0.8em; margin-inline-end: 0.4em;
  border: 2px solid currentColor; border-right-color: transparent; border-radius: 50%;
  animation: spin 0.7s linear infinite; vertical-align: -0.05em; }
@keyframes spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .spin { animation-duration: 2.4s; } }
.ask { border-radius: var(--r-out); padding: 1.1rem 1.25rem; margin: 1rem 0 0.8rem; background: var(--page); color: var(--page-ink); max-width: 46rem; }
.ask.bad { background: var(--accent); color: var(--accent-ink); }
.ask-head { margin: 0 0 0.8rem; font-size: 1.05rem; font-weight: var(--bold); }
.ask-list { display: grid; grid-template-columns: 6.5rem minmax(0, 1fr); gap: 0.55rem 1rem; margin: 0 0 1rem; }
.ask-list dt { font-size: 0.86rem; opacity: 0.8; padding-top: 0.1rem; }
.ask-list dd { margin: 0; font-size: 0.92rem; }
.ask .nu-mark.ok, .ask .nu-mark.caution { color: inherit; }
.can-list li.strong, .ask-can li.strong { font-weight: var(--bold); }
.ask-lead { margin: -0.3rem 0 0.9rem; font-size: 0.95rem; font-weight: var(--bold); }
.nu-btn.risky { color: var(--accent-ink); text-decoration: underline; text-underline-offset: 0.2em; font-weight: 400; }
.ask .nu-btn.risky { color: inherit; }
.ask-can { margin: 0; padding-inline-start: 1.1rem; display: grid; gap: 0.2rem; font-size: 0.88rem; line-height: 1.55; }
.ask-files { font-family: var(--mono); letter-spacing: 0; font-size: 0.78rem; overflow-wrap: anywhere; }
.ask .drop-actions { margin: 0; }
.ask .nu-btn.primary { background: var(--card); color: var(--page-ink); }
.ask .nu-btn.caution { background: var(--card); color: var(--accent-ink); }
.ask .nu-btn.quiet { color: inherit; }
.ask .nu-link { color: inherit; text-decoration: underline; }
@media (max-width: 40rem) { .ask-list { grid-template-columns: minmax(0, 1fr); gap: 0.1rem; } .ask-list dd { margin-bottom: 0.5rem; } }
.sum-list { margin: 0.3rem 0 0; padding-inline-start: 1.2rem; display: grid; gap: 0.15rem; font-size: 0.9rem; }

/* ---- 裏の一枚(中身を読む)。古い class 名のまま、同じ決まりに寄せる ---- */
.row { display: flex; gap: 0.9rem; align-items: flex-start; padding: 0.6rem 0; }
.row .text { display: flex; flex-direction: column; gap: 0.2rem; flex: 1; min-width: 0; }
.row .label { font-weight: var(--bold); }
.code { font-family: var(--mono); letter-spacing: 0; font-size: 0.78rem; color: var(--code); background: var(--code-bg);
  padding: 0.1rem 0.45rem; border-radius: var(--r-in); align-self: flex-start; overflow-wrap: anywhere; }
pre.code { white-space: pre-wrap; max-height: 24rem; overflow: auto; padding: 0.7rem 0.8rem; line-height: 1.5; margin: 0.4rem 0 0; align-self: stretch; }
.msg { margin: 0.7rem 0 0; color: var(--muted); font-size: 0.88rem; }
button { font: inherit; font-size: 0.9rem; padding: 0.45rem 1rem; border-radius: var(--r-in); border: 0;
  background: var(--paper); color: var(--ink); cursor: pointer; }
button:disabled { opacity: 0.45; cursor: default; }
button.primary { background: var(--page); color: var(--page-ink); font-weight: var(--bold); }
button.danger { background: var(--accent); color: var(--accent-ink); font-weight: var(--bold); }
button.quiet { background: transparent; color: var(--muted); }
details.fold > summary { cursor: pointer; color: var(--muted); font-size: 0.88rem; list-style: none; }
details.fold > summary::before { content: "▸ "; font-size: 0.75em; }
details.fold[open] > summary::before { content: "▾ "; }
details.fold { margin-bottom: 0.8rem; }
.form { display: grid; gap: 0.5rem; margin-top: 0.8rem; }
.form .actions { display: flex; gap: 0.5rem; align-items: center; }

.sheet { margin-top: 1rem; }
.sheet .stamp { display: flex; flex-wrap: wrap; gap: 0.4rem 0.8rem; align-items: baseline; padding: 0.7rem 0.9rem;
  border-radius: var(--r-in); font-size: 0.88rem; background: var(--paper); }
.sheet .stamp .who { font-weight: var(--bold); }
.sheet .stamp.ok .who { color: var(--ok-ink); }
.sheet .stamp.ok .who { --nu-icon: ${ICON_OK}; }
.sheet .stamp .who::before { ${ICON} }
.sheet .stamp.ng { background: var(--accent); color: var(--accent-ink); }
.sheet .stamp.ng .who { --nu-icon: ${ICON_CAUTION}; }
.sheet .stamp .id { font-size: 0.8rem; opacity: 0.85; overflow-wrap: anywhere; font-family: var(--mono); letter-spacing: 0; }
.sheet .meta { margin: 0.6rem 0 0; color: var(--muted); font-size: 0.88rem; }
.sheet .meta + .meta { margin-top: 0.2rem; }
.sheet .meta .k { color: var(--ink); font-weight: var(--bold); }
.sheet .icon { width: 1.5rem; height: 1.5rem; border-radius: var(--r-in); vertical-align: -0.35rem; margin-inline-end: 0.35rem; }
.sheet .actions { display: flex; gap: 0.5rem; margin-top: 1rem; flex-wrap: wrap; }
div.caution { margin-top: 1rem; padding: 0.8rem 1rem; border-radius: var(--r-in); background: var(--accent); color: var(--accent-ink); font-size: 0.9rem; }
div.caution { --nu-icon: ${ICON_CAUTION}; }
div.caution::before { ${ICON} }

.summary { border-radius: var(--r-out); padding: 1rem 1.2rem; margin: 0.9rem 0 1.2rem; background: var(--paper); display: grid; gap: 0.9rem; }
.sum-row { display: grid; grid-template-columns: 8rem minmax(0, 1fr); gap: 1rem; align-items: baseline; }
.sum-k { color: var(--muted); font-size: 0.86rem; }
.sum-v { font-size: 0.93rem; }
.sum-sub { display: block; color: var(--muted); font-size: 0.84rem; margin-top: 0.25rem; }
@media (max-width: 40rem) { .sum-row { grid-template-columns: minmax(0, 1fr); gap: 0.15rem; } }

.entry { margin-top: 1.4rem; display: flex; flex-direction: column; gap: 0.25rem; }
.entry .name { font-weight: var(--bold); display: flex; gap: 0.6rem; align-items: baseline; flex-wrap: wrap; }
.entry .fact { color: var(--muted); font-size: 0.88rem; }
.files { margin-top: 1rem; }
.files-head { display: flex; align-items: baseline; gap: 0.6rem; flex-wrap: wrap; margin-bottom: 0.4rem; }
.files-head .k { font-weight: var(--bold); font-size: 0.92rem; }
.files-head .n, .files-head .note { color: var(--muted); font-size: 0.82rem; }
.filegrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr)); gap: 0.4rem; align-items: start; }
.filegrid details { margin: 0; padding: 0.45rem 0.6rem; border-radius: var(--r-in); background: var(--paper); }
.filegrid details[open] { grid-column: 1 / -1; }
.filegrid summary { list-style: none; cursor: pointer; font-size: 0.86rem; overflow-wrap: anywhere; display: flex; align-items: baseline; gap: 0.4rem; }
.filegrid summary::-webkit-details-marker { display: none; }
.filegrid summary::before { content: "▸"; color: var(--muted); }
.filegrid details[open] > summary::before { content: "▾"; }
.filegrid summary .k { font-family: var(--mono); letter-spacing: 0; font-size: 0.9em; flex: 1; min-width: 0; }
.filegrid summary .k .dir { color: var(--muted); }
.filegrid summary .n { color: var(--muted); font-size: 0.8rem; font-variant-numeric: tabular-nums; }
.filegrid pre.code { margin-top: 0.5rem; max-height: 34rem; overflow: auto; }
.files.fold, .entry.fold { border-radius: var(--r-in); padding: 0.55rem 0.8rem; margin-top: 0.6rem; background: var(--paper); }
.files.fold > summary, .entry.fold > summary { list-style: none; cursor: pointer; display: flex; align-items: baseline; gap: 0.6rem; flex-wrap: wrap; }
.files.fold > summary::-webkit-details-marker, .entry.fold > summary::-webkit-details-marker { display: none; }
.files.fold > summary::before, .entry.fold > summary::before { content: "▸"; color: var(--muted); }
.files.fold[open] > summary::before, .entry.fold[open] > summary::before { content: "▾"; }
.files.fold > summary .k, .entry.fold > summary .name { font-weight: var(--bold); font-size: 0.92rem; }
.files.fold > summary .n, .entry.fold > summary .n, .files.fold > summary .note { color: var(--muted); font-size: 0.82rem; }
.entry.fold > summary .mark { font-size: 0.8rem; font-weight: var(--bold); }
.entry.fold > summary .mark.ok { color: var(--ok-ink); }
.entry.fold > summary .mark.ok { --nu-icon: ${ICON_OK}; }
.entry.fold > summary .mark::before { ${ICON} }
.entry.fold > summary .mark.ng { color: var(--accent-ink); }
.entry.fold > summary .mark.ng { --nu-icon: ${ICON_CAUTION}; }
.files.fold[open] > .filegrid, .entry.fold[open] { margin-top: 0.5rem; }
/* Firefox の設定(<setting-group class="nf">)。部品は Firefox のもの、色と角は nora-ui の値に置き換える。
   Firefox の色の名前(design tokens)は :root に @layer で置かれているので、ここで上書きすれば中の部品まで届く */
.nf {
  display: block; margin: 0.4rem 0 0.8rem;
  --color-accent-primary: var(--page-ink);
  --color-accent-primary-hover: color-mix(in srgb, var(--page-ink) 85%, var(--ink));
  --color-accent-primary-active: color-mix(in srgb, var(--page-ink) 70%, var(--ink));
  --color-accent-primary-selected: var(--page-ink);
  --text-color: var(--ink);
  --text-color-deemphasized: var(--muted);
  --background-color-box: var(--card);
  --background-color-canvas: var(--paper);
  --border-color: var(--line);
  --border-color-interactive: var(--line);
  --focus-outline-color: var(--ok-ink);
  --border-radius-small: var(--r-in);
  --border-radius-medium: var(--r-in);
  --border-radius-large: var(--r-out);
  /* 162 の新しい色(nova)は、押せる行の地に紫を使う。ページの色に寄せる */
  --button-background-color-hover: color-mix(in srgb, var(--page-ink) 16%, transparent);
  --button-background-color-active: color-mix(in srgb, var(--page-ink) 26%, transparent);
  --background-color-list-item-hover: color-mix(in srgb, var(--page-ink) 16%, transparent);
  --border-color-selected: var(--page-ink);
  color: var(--ink);
}
.nf input, .nf select { background: var(--paper); }
/* 絵で選ぶ札。幅を字の長さに任せず、一つの問いの中では同じ大きさに。選んだ札は、ふちだけでなく地も塗る */
.nf moz-visual-picker-item { flex: 0 1 8rem; min-width: 0; -moz-context-properties: fill, stroke; fill: var(--page-ink); stroke: var(--ink); }
.nf[data-ff-group="browserLayout"] moz-visual-picker-item { flex-basis: 16rem; }
/* 絵は札の上の端から。説明の行の数が違っても、絵の高さはそろう。地は紙のまま、札の塗りを染みこませない */
.nf moz-visual-picker-item::part(image) { margin-block-end: auto; background: var(--paper); }
.nf moz-visual-picker-item[checked] { --background-color-box: var(--page); }
/* 章の題が、いちばん大きい字(Firefox の見出しより上) */
.nf-title { font-size: 1.35rem; margin: 0.1rem 0 0.9rem; }
.nf-hint { margin: -0.5rem 0 1rem; color: var(--muted); font-size: 0.9rem; }
/* Firefox のまとまりは一つずつ一枚に。見出しは Firefox の部品が持つ */
.nf-card { padding-top: 1.1rem; scroll-margin-top: 1.2rem; }
/* Firefox の部品の css は、頁の section 全部に広い間を入れる。こちらの一枚は、こちらの間で */
.nu-group { display: block; }
.nf-card { display: flex; flex-direction: column; gap: 0.4rem; }
.nf-card > .nf { margin: 0; }
.nf-card > .nf-cardtitle { display: flex; align-items: center; gap: 0.5rem; font-size: 1.1rem; margin: 0 0 0.4rem; }
/* ロビー: 扉が四つ。扉はどこを押しても章へ、名前はその一枚へ */
.nf-doors { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr)); gap: 1rem; margin-bottom: 1.4rem; }
.nf-door { position: relative; margin: 0; padding: 1.4rem 1.6rem 1.2rem; }
.nf-door:hover { background: color-mix(in srgb, var(--page) 45%, var(--card)); }
.nf-door > h2 { font-size: 1.25rem; }
.nf-door > .nu-hint { margin: 0; }
.nf-door > h2 a { color: inherit; text-decoration: none; }
.nf-door > h2 a::after { content: ""; position: absolute; inset: 0; border-radius: var(--r-out); }
.nf-door > h2 a:focus-visible { outline: none; }
.nf-door > h2 a:focus-visible::after { outline: 2px solid var(--page-ink); }
.nf-door > ul { list-style: none; margin: 0.9rem 0 0 -0.6rem; padding: 0; }
.nf-door li { display: flex; }
.nf-door li a { position: relative; display: flex; align-items: center; gap: 0.4rem; padding: 0.3rem 0.6rem; border-radius: var(--r-in);
  color: var(--muted); font-size: 0.86rem; text-decoration: none; }
.nf-door li a:hover { background: var(--page); color: var(--page-ink); }
.nf-foot { display: flex; flex-wrap: wrap; gap: 0.4rem 1.6rem; font-size: 0.88rem; }
.nf-foot a { color: var(--muted); }
.nu-group[id] { scroll-margin-top: 1.2rem; }
/* 中身が全部隠れたまとまりは、一枚ごと隠す(Firefox が見せない条件のとき) */
.nf-card:not(:has(> .nu-row, > setting-group:not([data-hidden-by-setting-group]))) { display: none; }
/* 三つそろった同じ答え。することは、右に縦に並べる */
.nf-same-do { display: flex; flex-direction: column; align-items: stretch; gap: 0.2rem; flex: none; }
.nf-more { display: inline-block; margin: 0.2rem 0 0.4rem; font-size: 0.88rem; }
.nf-wait { color: var(--muted); font-size: 0.88rem; margin: 0 0 1rem; }
.nf-list { margin: 0.2rem 0 0.6rem; padding-inline-start: 1.2rem; font-size: 0.86rem; }
.nf-list code { font-size: 0.82rem; }

/* 機能をさがす: 一覧の上の一行。一覧が長くて巻いても、上に残る */
.nf-find { position: sticky; top: 0; z-index: 1; background: var(--paper); padding-bottom: 0.6rem; flex: none; }
.nf-find input { box-sizing: border-box; width: 100%; font-size: 0.93rem; padding: 0.5rem 0.7rem; letter-spacing: inherit; }
.nf-find input:focus-visible { outline-offset: -2px; }
/* ロビーでは、扉の上に短く */
.nu-page > .nf-find { position: static; max-width: 22rem; margin-bottom: 1.2rem; padding: 0; }
@media (max-width: 46rem) { .nf-find { position: static; width: 100%; } }
/* 合うもの: 一枚の紙に行が並ぶ。上の段に名前とキー、下の段に置いてある場所 */
.nf-hits { list-style: none; margin: 0 0 1.6rem; padding: 0.5rem; }
.nf-hit { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0.05rem 1rem; align-items: baseline; width: 100%;
  text-align: start; background: none; padding: 0.55rem 0.8rem; font-size: 0.95rem; }
.nf-hit:hover, .nf-hit:focus-visible { background: var(--page); outline: none; }
.nf-hit-title mark { background: none; color: var(--page-ink); font-weight: var(--bold); }
.nf-hit-where { grid-column: 1 / -1; color: var(--muted); font-size: 0.82rem; }
.nf-hit kbd { color: var(--muted); font-size: 0.8rem; }
/* 連れていった行。少しのあいだ塗って、消える(ふちの広がりは余白の代わりで、影ではない) */
setting-control { border-radius: 2px; transition: background-color 0.6s, box-shadow 0.6s; }
.nu-row { border-radius: 2px; transition: background-color 0.6s, box-shadow 0.6s; }
setting-control[data-found], .nu-row[data-found] { display: block; background: var(--page); box-shadow: 0 0 0 0.5rem var(--page); }
.nu-row[data-found] { display: flex; }
.nu-group { transition: background-color 0.6s; }
.nu-group[data-found] { background: color-mix(in srgb, var(--page) 55%, var(--card)); }
`;

/** 一度だけ <style> を head に置く(nora-ui の後ろに) */
export function mountStyles(): void {
  if (document.getElementById("nora-settings-css")) return;
  const el = document.createElement("style");
  el.id = "nora-settings-css";
  el.textContent = css;
  document.head.appendChild(el);
}
