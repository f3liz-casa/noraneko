// SPDX-License-Identifier: MPL-2.0

/**
 * 実演。noraneko が自分でカーソルと字幕を描き、台本どおりに自分の UI を動かして見せる。
 *
 *   noraneko.demo.play({ steps: [{ do: "click", to: "#PanelUI-menu-button" }] })   → "done" | "stopped"
 *   noraneko.demo.play(noraneko.demo.sample())
 *   noraneko.demo.stop()
 *
 * 窓(chrome)の中の名前なので、web の頁からは見えない。ふだんは何も出ない。
 * `noraneko.demo.menu` を true にすると、「ヘルプ」の menu に見本を演じる行が一つ出る。
 *
 * 人が触ったら(Esc、打鍵、click、wheel、mouse を大きめに動かす)すぐ止まって、始まる前に戻す。
 * 台本の言葉: ops/script.ts
 */

import { t } from "../../lib/i18n.ts";
import { play, stop } from "./play.ts";
import { sample } from "./sample.ts";

const PREF = "noraneko.demo.menu";

export function init(): void {
  const win = window as any;
  if (!win.toolbar.visible) return; // 小さな窓では演じない
  (win.noraneko ??= {}).demo = { play, stop, sample };

  const help = document.getElementById("menu_HelpPopup");
  if (!help) return;
  const item = (document as any).createXULElement("menuitem");
  item.id = "nora-demo-play";
  const follow = () => {
    item.setAttribute("label", t("demo.menu"));
    item.hidden = !Services.prefs.getBoolPref(PREF, false);
  };
  item.addEventListener("command", () => play(sample()).catch(console.error));
  help.append(item);
  follow();
  Services.prefs.addObserver(PREF, follow);
  window.addEventListener("unload", () => Services.prefs.removeObserver(PREF, follow), { once: true });
}

export function _metadata() {
  return { moduleName: "demo", dependencies: [], softDependencies: ["tabbrowser"] };
}
