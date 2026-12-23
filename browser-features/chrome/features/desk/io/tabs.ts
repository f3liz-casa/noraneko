// SPDX-License-Identifier: MPL-2.0
// 窓のタブを読み、しまい、出す。読むのは tabbrowser の鏡、動かすのは gBrowser の公開の名前だけ。
//
// しまう = Firefox の hideTab。タブは閉じないので、書きかけも戻る履歴もそのまま。
// 覚えるのはタブと窓の覚書(SessionStore)だけ。別の置き場は作らない。

import { appState, tabById } from "../../tabbrowser/state/store.ts";
import type { DeskTab, Errand, Sheet } from "../ops/errands.ts";

const win = window as any;
const { SessionStore } = win;

const HIDER = "noraneko-desk";
const TAB_KEY = "noraneko-errand";
const DAY_KEY = "noraneko-desk-day";

type Memo = { id: string; words?: string };

function memoOf(tab: any): Memo | null {
  try {
    return JSON.parse(SessionStore.getCustomTabValue(tab, TAB_KEY) || "null");
  } catch {
    return null;
  }
}
const remember = (tab: any, memo: Memo) => SessionStore.setCustomTabValue(tab, TAB_KEY, JSON.stringify(memo));

/** タブの用事。まだ無ければ、開いた元と同じ用事か、新しい用事 */
export function settle(tab: any): Memo {
  const had = memoOf(tab);
  if (had) return had;
  const from = tab.openerTab && tab.openerTab !== tab && !tab.openerTab.pinned ? settle(tab.openerTab) : null;
  const memo = from ?? { id: crypto.randomUUID() };
  remember(tab, memo);
  return memo;
}

/**
 * 閉じたタブが一枚だけ戻ってきた。仲間がみんな「続き」に居るなら、人が戻したのは用事ではなくこの一枚なので、
 * 別の用事にする(同じままだと、次に選んだときに、しまった仲間まで帯に出てくる)
 */
export function returned(tab: any): void {
  const { id, words } = settle(tab);
  const friends = win.gBrowser.tabs.filter((t: any) => t !== tab && memoOf(t)?.id === id);
  if (friends.length && friends.every(restingTab)) remember(tab, { id: crypto.randomUUID(), words });
}

const restingTab = (tab: any): boolean => tab.hidden && SessionStore.getCustomTabValue(tab, "hiddenBy") === HIDER;

export function siteOf(uri: nsIURI | undefined): string | null {
  if (!uri || (!uri.schemeIs("http") && !uri.schemeIs("https"))) return null;
  try {
    return Services.eTLD.getBaseDomain(uri);
  } catch {
    return uri.asciiHost; // IP、localhost
  }
}

/** 机と「続き」のタブ。ほかの拡張が隠したタブには触らない */
export function read(): DeskTab[] {
  const { tabs, tabOrder, groups } = appState.value;
  const out: DeskTab[] = [];
  for (const key of tabOrder) {
    const data = tabs[key];
    const tab = tabById(key);
    if (!tab?.isConnected || tab.closing || (tab.hidden && !restingTab(tab))) continue;
    const memo = settle(tab);
    const group = data.groupId ? groups[data.groupId] : undefined;
    const { camera, microphone, screen } = data.sharingState ?? {};
    out.push({
      key,
      errand: memo.id,
      words: memo.words,
      group: group && { id: group.id, label: group.title },
      title: tab.label,
      site: siteOf(tab.linkedBrowser?.currentURI),
      lastUsed: tab.selected ? Date.now() : tab.lastAccessed,
      pinned: tab.pinned,
      selected: tab.selected,
      resting: restingTab(tab),
      busy: !!(data.soundPlaying || camera || microphone || screen),
    });
  }
  return out;
}

export const keyOf = (tab: any): string | undefined => appState.value.tabOrder.find((key) => tabById(key) === tab);

export function join(key: string, errand: string, words?: string): void {
  const tab = tabById(key);
  if (tab) remember(tab, { id: errand, words });
}

/** 用事の始まりの検索の言葉を覚える。最初の一つだけ */
export function rememberWords(tab: any, words: string): void {
  const memo = settle(tab);
  if (!memo.words) remember(tab, { ...memo, words });
}

export function rest(errands: readonly Errand[]): void {
  for (const { tabs } of errands) for (const { key } of tabs) win.gBrowser.hideTab(tabById(key), HIDER);
}

export function bringBack(errand: Errand, select = true): void {
  const tabs = errand.tabs.map((t) => tabById(t.key)).filter(Boolean);
  for (const tab of tabs) win.gBrowser.showTab(tab);
  const last = [...errand.tabs].sort((a, b) => b.lastUsed - a.lastUsed)[0];
  if (select && last) win.gBrowser.selectedTab = tabById(last.key);
}

/** 閉じる。新しいタブの「さっきの続き」から戻れる */
export const close = (errand: Errand): void => win.gBrowser.removeTabs(errand.tabs.map((t) => tabById(t.key)));

/** 用事の紙の印を付ける(見た目は ui/strip.css) */
export function markSheets(sheets: ReadonlyMap<string, Sheet>): void {
  for (const key of appState.value.tabOrder) {
    const tab = tabById(key), sheet = sheets.get(key);
    if (sheet) tab?.setAttribute("nora-desk-sheet", sheet);
    else tab?.removeAttribute("nora-desk-sheet");
  }
}

/** 隠したものを全部出す(この機能を切ったとき) */
export function showAll(): void {
  for (const tab of win.gBrowser.tabs) if (restingTab(tab)) win.gBrowser.showTab(tab);
}

export const lastDay = (): string => SessionStore.getCustomWindowValue(window, DAY_KEY);
export const setDay = (day: string): void => SessionStore.setCustomWindowValue(window, DAY_KEY, day);

/** 検索の頁なら、その言葉 */
export function searchWords(url: string): string {
  try {
    const service = (Services as any).search ??
      ChromeUtils.importESModule("moz-src:///toolkit/components/search/SearchService.sys.mjs" as any).SearchService;
    return service.parseSubmissionURL(url).terms;
  } catch {
    return ""; // 検索の仕組みの用意がまだ
  }
}

/**
 * Firefox は見えているタブだけを数えて、最後の一枚を閉じると窓ごと閉じる。「続き」が残っているあいだは、
 * 窓を閉じずに新しいタブを一枚置く。返り値で元に戻す。
 */
export function keepWindow(): () => void {
  const gb = win.gBrowser;
  const { removeTab, removeTabs } = gb;
  const guard = (options: any) => (gb.tabs.some(restingTab) ? { ...options, closeWindowWithLastTab: false } : options);
  gb.removeTab = (tab: any, options?: any) => removeTab.call(gb, tab, guard(options));
  gb.removeTabs = (tabs: any, options?: any) => removeTabs.call(gb, tabs, guard(options));
  return () => {
    gb.removeTab = removeTab;
    gb.removeTabs = removeTabs;
  };
}
