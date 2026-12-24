// SPDX-License-Identifier: MPL-2.0
// 「入れると、どこが変わるか」を、小さな窓の絵で。
//
// 言葉の確かめで、六人とも一覧の行(「タブに、この drop の目印を付けます」)より先に
// 「で、どこに出るの?」を知りたがった。行は正確だけれど、場所は書いていない。
// だから宣言(と、どの頁で動くか)から、窓のどこに灯りがつくかを描く。
//
// 描けるのは **だいたいの場所** だけ。ボタンがツールバーのどこに置かれるかまでは、宣言に無い。
// 絵の下にそう書いておく。正確なのは横の行のほう。

import type { Areas } from "../lib/grants.ts";
import { t } from "@nora/shared/nora-ui/i18n/mod.ts";

/** sure: 宣言が署名で確かめられたか。確かめられなければ「これより広く触るかもしれない」と添える */
export function WindowMap({ a, sure }: { a: Areas; sure: boolean }) {
  const lit = (on: boolean) => (on ? "wm-lit" : "wm-off");
  const legend: string[] = [];
  if (a.window && !a.tabs && !a.menu && !a.side && !a.looks) legend.push(t("drops.map.window"));
  if (a.tabs) legend.push(t("drops.map.tabs"));
  if (a.menu) legend.push(t("drops.map.menu"));
  if (a.side) legend.push(t("drops.map.side"));
  if (a.page === "web") legend.push(t("drops.map.page"));
  if (a.page === "newtab") legend.push(t("drops.map.newtab"));
  if (a.looks) legend.push(t("drops.map.looks"));
  if (a.settings) legend.push(t("drops.map.settings"));
  return (
    <figure class="wmap">
      <svg viewBox="0 0 168 104" role="img" aria-label={legend.join("、")}>
        <rect class={`wm-frame ${a.window ? "on" : ""} ${a.looks ? "looks" : ""}`} x="2" y="2" width="164" height="100" rx="9" />
        {[10, 44, 78].map((x, i) => <rect key={x} class={lit(a.tabs && i < 2)} x={x} y="9" width="30" height="11" rx="3" />)}
        <rect class={lit(a.window && !a.tabs && !a.side && !a.menu && !a.page && !a.looks)} x="8" y="25" width="152" height="9" rx="3" />
        <rect class={lit(a.side)} x="8" y="39" width="32" height="56" rx="4" />
        <rect class={lit(!!a.page)} x="45" y="39" width="115" height="56" rx="4" />
        {a.menu && (
          <g class="wm-menu">
            <rect x="58" y="17" width="46" height="34" rx="4" />
            <line x1="64" y1="26" x2="96" y2="26" />
            <line x1="64" y1="34" x2="92" y2="34" />
            <line class="wm-new" x1="64" y1="42" x2="98" y2="42" />
          </g>
        )}
      </svg>
      <figcaption>
        {legend.length > 0 && <ul class="wm-legend">{legend.map((l) => <li key={l}>{l}</li>)}</ul>}
        {a.keys.length > 0 && (
          <p class="wm-keys">
            {t("drops.map.keys")} {a.keys.slice(0, 4).map((k) => <kbd key={k}>{k}</kbd>)}
            {a.keys.length > 4 && <span class="nu-desc"> {t("drops.map.moreKeys", { n: a.keys.length - 4 })}</span>}
          </p>
        )}
        <p class="wm-note">{t(sure ? "drops.map.note" : "drops.map.noteUnsure")}</p>
      </figcaption>
    </figure>
  );
}
