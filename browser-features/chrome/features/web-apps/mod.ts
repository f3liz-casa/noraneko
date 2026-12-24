// SPDX-License-Identifier: MPL-2.0

/**
 * ウェブページを、一つのアプリとして開く(docs/decisions/0016)。
 *
 * 窓、覚書、OS への登録は Firefox のもの(browser/components/taskbartabs)。ここにあるのは入口だけ:
 *   - ふつうの窓: タブの右クリックに一行。Firefox がアドレスバーに出すボタンは出さない
 *   - アプリの窓: Firefox のボタンに、何が起こるかの言葉を付ける
 * 使えるかどうかの pref は、起動の引数より先に要るので modules/NoranekoStartup にある。
 */

import css from "./web-apps.css?inline";
import { t } from "../../lib/i18n.ts";

const win = window as any;
const doc = document as any;

const taskbarTabs = () =>
  (ChromeUtils.importESModule("moz-src:///browser/components/taskbartabs/TaskbarTabs.sys.mjs" as any) as any).TaskbarTabs;

function usable(tab: any): boolean {
  const uri = tab?.linkedBrowser?.currentURI;
  return Services.prefs.getBoolPref("browser.taskbarTabs.enabled", false) &&
    ["win", "linux"].includes(win.AppConstants.platform) &&
    !!uri && (uri.schemeIs("https") || uri.schemeIs("http"));
}

function addMenuItem(): void {
  const item = doc.createXULElement("menuitem");
  item.id = "nora-open-as-app";
  item.addEventListener("command", () => {
    void taskbarTabs().moveTabIntoTaskbarTab(win.TabContextMenu.contextTab).catch(console.error);
  });
  doc.getElementById("context_moveTabOptions").after(item);
  doc.getElementById("tabContextMenu").addEventListener("popupshowing", (e: Event) => {
    if (e.target !== e.currentTarget) return;
    const tab = win.TabContextMenu.contextTab;
    item.hidden = !usable(tab) || tab.multiselected;
    item.setAttribute("label", t("webApps.open"));
  });
}

export function init(): void {
  if (!win.toolbar.visible || win.PrivateBrowsingUtils.isWindowPrivate(window)) return;
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(css);
  doc.adoptedStyleSheets.push(sheet);
  if (doc.documentElement.hasAttribute("taskbartab")) {
    const back = doc.getElementById("taskbar-tabs-button");
    back?.removeAttribute("data-l10n-id");
    back?.setAttribute("tooltiptext", t("webApps.back"));
  } else {
    addMenuItem();
  }
}

export function _metadata() {
  return { moduleName: "web-apps", dependencies: [], softDependencies: [] };
}
