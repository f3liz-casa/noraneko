// SPDX-License-Identifier: MPL-2.0

// about-preferences: add a "Noraneko" entry to about:preferences and open
// about:nora:settings. It replaced the NRAboutPreferences JSActor (removed), which
// loaded about-preferences.js as a chrome subscript.
//
// 162.0.1 では about:preferences にも挿し込みが効く(2026-12-23 に実機で確かめた)。
// 162 で左の一覧が <moz-page-nav> に替わったので、その形と、それより前の richlistbox の形の両方を持つ。

import {
  defineContent,
  defineParent,
  type ActorMeta,
} from "../_shared/defineActor.ts";
import { UNSENT_ROWS, withoutRows } from "./unsent.ts";

export const meta: ActorMeta = {
  id: "about-preferences@noraneko.app",
  version: "1.0.0",
  namespace: "noraAboutPreferences",
  matches: ["about:preferences*", "about:settings*"],
  runAt: "document_end",
};

const LABEL = "Noraneko";
const ICON = "chrome://branding/content/icon32.png";
const SETTINGS_URL = "about:nora:settings";

export const parent = defineParent({
  openSettings(): void {
    const win = Services.wm.getMostRecentWindow("navigator:browser") as any;
    win.gBrowser.selectedTab = win.gBrowser.addTab(SETTINGS_URL, {
      relatedToCurrent: true,
      triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal(),
    });
  },
});

/**
 * 送っていない利用データの行を、「データの収集」から外す(docs/decisions/0011)。
 * 読む前でも描いたあとでも、同じ所(initSettingGroup)を通して置き直す。161 までの形(XUL の行)には無い
 */
function dropUnsent(): void {
  const win = window as any;
  const { AppConstants } = win.ChromeUtils.importESModule("resource://gre/modules/AppConstants.sys.mjs");
  const groups = win.SettingGroupManager;
  if (AppConstants.MOZILLA_OFFICIAL || !groups) return;
  const drop = (id: string) => {
    if (id !== "dataCollection") return;
    Object.assign(groups.get(id), withoutRows(groups.get(id), UNSENT_ROWS));
    for (const el of document.querySelectorAll<any>(`setting-group[groupid="${id}"]`)) if (el.config) el.config = { ...groups.get(id) };
  };
  if (groups.has("dataCollection")) drop("dataCollection");
  else groups.onRegister?.(drop); // 節を開くまで読まないことがある
}

export const content = defineContent<typeof parent>((parent) => {
  try {
    dropUnsent();
  } catch (e) {
    console.error("[about-preferences] 送っていない行を外せなかった", e);
  }

  const navRoot = document?.querySelector("#categories");
  if (!navRoot || document.querySelector("#category-nora-link")) return;

  if (navRoot.localName === "moz-page-nav") {
    // 162 から左の一覧は <moz-page-nav> と <moz-page-nav-button>(richlistbox ではない)。
    // 「拡張機能とテーマ」と同じ下の欄(slot="secondary-nav")に、外のページへの入口として置く。
    // view も href も持たせず、押されたら自分で開く(capture で止めないと、一覧が「選ばれた」ことにする)
    const button = document.createElement("moz-page-nav-button");
    button.id = "category-nora-link";
    button.setAttribute("slot", "secondary-nav");
    button.setAttribute("iconsrc", ICON);
    button.textContent = LABEL;
    button.addEventListener(
      "click",
      (e: Event) => {
        e.stopPropagation();
        e.preventDefault();
        parent.openSettings();
      },
      true,
    );
    const addons = navRoot.querySelector("#addonsButton");
    if (addons) addons.before(button);
    else navRoot.appendChild(button);
    return;
  }

  // 161 まで: richlistbox の一行(XUL)。絵は CSS ではなく CSSOM で(style 属性は CSP に止められうる)
  const fragment = (window as any).MozXULElement.parseXULToFragment(`
    <richlistitem id="category-nora-link" class="category" align="center" tooltiptext="${LABEL}">
      <image class="category-icon" />
      <label class="category-name" flex="1">${LABEL}</label>
    </richlistitem>
  `);
  navRoot.appendChild(fragment);
  const item = document.querySelector("#category-nora-link") as HTMLElement | null;
  const icon = item?.querySelector(".category-icon") as HTMLElement | null;
  if (icon) icon.style.listStyleImage = `url("${ICON}")`;
  item?.addEventListener("click", () => parent.openSettings());
});
