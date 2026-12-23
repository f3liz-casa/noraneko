// SPDX-License-Identifier: MPL-2.0

/**
 * 実演。noraneko が自分でカーソルと字幕を描き、台本どおりに自分の UI を動かして見せる。
 *
 *   noraneko.demo.play({ steps: [{ do: "click", to: "#PanelUI-menu-button" }] })   → "done" | "stopped"
 *   noraneko.demo.play(noraneko.demo.sample())   Firefox の素の UI の見本
 *   noraneko.demo.play(noraneko.demo.desk())     「机と続き」
 *   noraneko.demo.stop()
 *
 * 窓(chrome)の中の名前なので、web の頁からは見えない。ふだんは何も出ない。
 * `noraneko.demo.menu` を true にすると、「ヘルプ」の menu に、演じる行が二つ出る。
 *
 * 人が触ったら(Esc、打鍵、click、wheel、mouse を大きめに動かす)すぐ止まって、始まる前に戻す。
 * 台本の言葉: ops/script.ts
 */

import { t } from "../../lib/i18n.ts";
import { desk } from "./desk.ts";
import { play, stop } from "./play.ts";
import { sample } from "./sample.ts";

const PREF = "noraneko.demo.menu";

export function init(): void {
  const win = window as any;
  if (!win.toolbar.visible) return; // 小さな窓では演じない
  (win.noraneko ??= {}).demo = { play, stop, sample, desk };

  const help = document.getElementById("menu_HelpPopup");
  if (!help) return;
  const items = [["nora-demo-play", "demo.menu", sample], ["nora-demo-desk", "demo.desk.menu", desk]] as const;
  const rows = items.map(([id, label, script]) => {
    const row = (document as any).createXULElement("menuitem");
    row.id = id;
    row.setAttribute("label", t(label));
    row.addEventListener("command", () => play(script()).catch(console.error));
    return row;
  });
  help.append(...rows);
  const follow = () => {
    for (const row of rows) row.hidden = !Services.prefs.getBoolPref(PREF, false);
  };
  follow();
  Services.prefs.addObserver(PREF, follow);
  window.addEventListener("unload", () => Services.prefs.removeObserver(PREF, follow), { once: true });
}

export function _metadata() {
  return { moduleName: "demo", dependencies: [], softDependencies: ["tabbrowser"] };
}
