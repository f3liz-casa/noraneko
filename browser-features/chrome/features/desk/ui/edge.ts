// SPDX-License-Identifier: MPL-2.0
// 縦の帯のふち。つまんで広げる・細くするのは Firefox のまま。二度押すと、細い帯と元の幅を行き来する。
// 左端のボタンが無くても、幅のことは幅のところで済むように(docs/decisions/0019)。

import { t } from "../../../lib/i18n.ts";

const win = window as any;

export function easyEdge(): () => void {
  const edge = document.getElementById("sidebar-launcher-splitter");
  const fold = () => {
    // ほかの選びかた(指すと広がる、隠す)では、ふちの意味が変わるので何もしない
    if (win.SidebarController.sidebarRevampVisibility === "always-show") win.SidebarController.handleToolbarButtonClick();
  };
  edge?.setAttribute("tooltiptext", t("desk.edge"));
  edge?.addEventListener("dblclick", fold);
  return () => {
    edge?.removeAttribute("tooltiptext");
    edge?.removeEventListener("dblclick", fold);
  };
}
