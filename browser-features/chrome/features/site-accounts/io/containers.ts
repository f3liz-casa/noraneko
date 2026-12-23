// SPDX-License-Identifier: MPL-2.0
// コンテナー・cookie・タブを Gecko から読み、タブを開く。

import { NONE, type OpenTab, samePageTab } from "../ops/accounts.ts";

// browser.js が窓に置いている名前を使う(module の置き場所は Firefox の版で動く)
const { ContextualIdentityService } = window as any;

/** タブを別のコンテナーへ移す本家の仕組み(サイトを一つのコンテナーに結ぶ設定)が効いているか */
const SWITCH_PREF = "privacy.containers.switchDuringNavigation.enabled";

const win = window as any;

export interface Container {
  id: number;
  name: string;
  color?: string;
  icon?: string;
}

/** 窓で選ばれているタブの、web のページ。それ以外(about: など)は null */
export interface Page {
  tab: any;
  uri: nsIURI;
  host: string;
  /** cookie を分け合う範囲(eTLD+1)。IP や localhost は host そのもの */
  site: string;
  userContextId: number;
}

export const enabled = (): boolean => Services.prefs.getBoolPref("privacy.userContext.enabled", false);

export const containers = (): Container[] =>
  ContextualIdentityService.getPublicIdentities().map((i: any) => ({
    id: i.userContextId,
    name: ContextualIdentityService.getUserContextLabel(i.userContextId),
    color: i.color,
    icon: i.icon,
  }));

function siteOf(uri: nsIURI): string | null {
  if (!uri.schemeIs("http") && !uri.schemeIs("https")) return null;
  try {
    return Services.eTLD.getBaseDomain(uri);
  } catch {
    return uri.asciiHost; // IP、localhost
  }
}

export function currentPage(): Page | null {
  const tab = win.gBrowser.selectedTab;
  const uri: nsIURI | undefined = tab?.linkedBrowser?.currentURI;
  const site = uri && siteOf(uri);
  return site ? { tab, uri: uri!, host: uri!.asciiHost, site, userContextId: tab.userContextId } : null;
}

/** private でない、すべての窓のタブ */
function* allTabs(): Generator<any> {
  for (const w of Services.wm.getEnumerator("navigator:browser") as any) {
    if (w.closed || !w.gBrowser || w.PrivateBrowsingUtils.isWindowPrivate(w)) continue;
    yield* w.gBrowser.tabs;
  }
}

/** このサイトの cookie を持っているか、このサイトのタブが開いているコンテナー */
export function usedBy(site: string, ids: readonly number[]): Set<number> {
  const used = new Set<number>();
  for (const userContextId of [NONE, ...ids]) {
    if (Services.cookies.getCookiesFromHost(site, { userContextId } as any).length > 0) used.add(userContextId);
  }
  for (const tab of allTabs()) {
    if (!used.has(tab.userContextId) && siteOf(tab.linkedBrowser.currentURI) === site) used.add(tab.userContextId);
  }
  return used;
}

/** この窓で、同じページをそのコンテナーで開いているタブ */
export function openedTab(page: Page, userContextId: number): any | undefined {
  const tabs: (OpenTab & { tab: any })[] = win.gBrowser.visibleTabs.map((tab: any) => ({
    tab,
    userContextId: tab.userContextId,
    url: tab.linkedBrowser.currentURI.spec,
  }));
  return samePageTab(tabs, userContextId, page.uri.spec)?.tab;
}

/** 同じページをそのコンテナーで見る。もう開いていればそのタブへ、無ければ隣に開く */
export function openIn(page: Page, userContextId: number): void {
  const { gBrowser } = win;
  const opened = openedTab(page, userContextId);
  if (opened) {
    gBrowser.selectedTab = opened;
    return;
  }
  // 本家の TabContextMenu.reopenInContainer と同じ: principal は、行き先のコンテナーのものに替える
  const from = page.tab.linkedBrowser.contentPrincipal;
  const ssm = Services.scriptSecurityManager;
  const triggeringPrincipal = from.isContentPrincipal
    ? ssm.principalWithOA(from, { userContextId } as any)
    : ssm.createNullPrincipal({ userContextId } as any);
  gBrowser.selectedTab = gBrowser.addTab(page.uri.spec, {
    userContextId,
    pinned: page.tab.pinned,
    tabIndex: gBrowser.tabs.indexOf(page.tab) + 1,
    triggeringPrincipal,
  });
}

/**
 * このサイトを「いつもこのコンテナーで開く」と結んである先(Firefox 162 から。既定では off)。
 * 結んであると、ほかのコンテナーで開いても Firefox がそこへ移し直すので、切り替えられない
 */
export function boundTo(page: Page): number | null {
  if (!Services.prefs.getBoolPref(SWITCH_PREF, false)) return null;
  return ContextualIdentityService.getSiteAssociation?.(page.host) || null;
}

export const unbind = (page: Page): void => ContextualIdentityService.removeSiteAssociation(page.host);

const TOPICS = ["contextual-identity-created", "contextual-identity-updated", "contextual-identity-deleted"];

/** ページ・タブ・コンテナーが変わるたびに呼ぶ。返り値で外す */
export function watch(onChange: () => void): () => void {
  // タブを選び直したときも来る。中の frame の移動は見ない
  const listener = {
    onLocationChange: (progress: { isTopLevel: boolean }) => progress.isTopLevel && onChange(),
  };
  const observer = () => onChange();
  win.gBrowser.addProgressListener(listener);
  win.gBrowser.tabContainer.addEventListener("TabClose", onChange);
  for (const topic of TOPICS) Services.obs.addObserver(observer, topic);
  return () => {
    win.gBrowser?.removeProgressListener(listener);
    win.gBrowser?.tabContainer.removeEventListener("TabClose", onChange);
    for (const topic of TOPICS) Services.obs.removeObserver(observer, topic);
  };
}
