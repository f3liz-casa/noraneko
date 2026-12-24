// SPDX-License-Identifier: MPL-2.0
// 帯の端の「続き」と、押すと開く一枚。縦の帯では、いちばん下の一行になる。

import shelfCss from "./shelf.css?inline";
import stripCss from "./strip.css?inline";
import { t } from "../../../lib/i18n.ts";
import { daysAgo, type Errand } from "../ops/errands.ts";

export interface ShelfActions {
  look(): { resting: Errand[]; tidyable: Errand[] };
  open(errand: Errand): void;
  close(errand: Errand): void;
  tidy(errands: Errand[]): void;
}

export interface Shelf {
  draw(): void;
  remove(): void;
}

const doc = document as any;
const win = window as any;

function html(tag: string, className: string, text = ""): any {
  const el = doc.createElementNS("http://www.w3.org/1999/xhtml", tag);
  el.className = className;
  el.textContent = text;
  return el;
}

function when(errand: Errand): string {
  const n = daysAgo(errand.lastUsed, Date.now());
  const day = n === 0 ? t("desk.today") : n === 1 ? t("desk.yesterday") : t("desk.daysAgo", { n });
  return errand.tabs.length > 1 ? t("desk.tabsAndDay", { n: errand.tabs.length, day }) : day;
}

/** 縦の帯(サイドバーの上の Firefox の縦のタブ)か */
const vertical = (): boolean => !!doc.getElementById("vertical-tabs")?.contains(win.gBrowser.tabContainer);

export function createShelf(actions: ShelfActions): Shelf {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(shelfCss + stripCss);
  doc.adoptedStyleSheets.push(sheet);
  doc.documentElement.setAttribute("nora-desk", "true");

  const button = doc.createXULElement("toolbarbutton");
  button.id = "nora-desk-button";
  button.setAttribute("aria-haspopup", "dialog");
  button.setAttribute("tooltiptext", t("desk.tooltip"));
  button.setAttribute("skipintoolbarset", "true"); // ツールバーを組み直すときに、片づけられないように
  button.setAttribute("wrap", "true"); // 細い縦の帯では、字を折り返す
  button.hidden = true;
  const place = () => {
    const strip = win.gBrowser.tabContainer;
    const beside = vertical() ? strip : (doc.getElementById("alltabs-button") ?? strip);
    if (beside.nextElementSibling !== button) beside.after(button);
  };
  place();
  Services.obs.addObserver(place, "tabstrip-orientation-change");

  const panel = doc.createXULElement("panel");
  panel.id = "nora-desk-panel";
  panel.setAttribute("type", "arrow");
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", t("desk.title"));
  const list = html("div", "nora-desk-list");
  panel.append(list);
  doc.getElementById("mainPopupSet").append(panel);

  const fill = () => {
    const { resting, tidyable } = actions.look();
    const rows = resting.map((errand) => {
      const row = html("div", "nora-desk-row");
      const open = html("button", "nora-desk-open");
      open.append(html("span", "nora-desk-name", errand.name), html("span", "nora-desk-when", when(errand)));
      open.title = errand.tabs.map((tab) => tab.title).join("\n");
      open.addEventListener("click", () => {
        panel.hidePopup();
        actions.open(errand);
      });
      const close = html("button", "nora-desk-close", t("desk.close"));
      close.setAttribute("aria-label", t("desk.closeNamed", { name: errand.name }));
      close.addEventListener("click", () => actions.close(errand));
      row.append(open, close);
      return row;
    });
    if (tidyable.length) {
      const tidy = html("button", "nora-desk-tidy", t("desk.tidy"));
      tidy.addEventListener("click", () => {
        panel.hidePopup();
        actions.tidy(tidyable);
      });
      rows.unshift(tidy);
    }
    list.replaceChildren(...rows);
  };

  const draw = () => {
    const { resting, tidyable } = actions.look();
    const away = resting.flatMap((errand) => errand.tabs).filter((tab) => tab.resting).length;
    button.hidden = resting.length + tidyable.length === 0;
    button.setAttribute("label", away ? t("desk.count", { n: away }) : t("desk.title"));
    if (panel.state !== "open") return;
    if (button.hidden) panel.hidePopup();
    else fill();
  };

  button.addEventListener("command", () => {
    fill();
    panel.openPopup(button, vertical() ? "bottomright bottomleft" : "bottomright topright");
  });
  panel.addEventListener("popupshown", () => {
    button.setAttribute("open", "true");
    list.querySelector("button")?.focus();
  });
  panel.addEventListener("popuphidden", () => button.removeAttribute("open"));

  return {
    draw,
    remove() {
      Services.obs.removeObserver(place, "tabstrip-orientation-change");
      button.remove();
      panel.remove();
      doc.documentElement.removeAttribute("nora-desk");
      doc.adoptedStyleSheets = doc.adoptedStyleSheets.filter((s: CSSStyleSheet) => s !== sheet);
    },
  };
}
