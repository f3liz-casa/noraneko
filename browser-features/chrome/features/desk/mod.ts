// SPDX-License-Identifier: MPL-2.0

/**
 * 机と続き。帯には、いま行き来している用事だけ。ほかの用事は、帯の端の「続き」に。
 *
 * タブは開きかたのつながりで、ひとりでに用事にまとまる(ops/errands.ts)。使っている最中には何も動かさない。
 * 机から「続き」へ移るのは二つだけ: 人が「ほかのタブをしまう」を押したとき、日が変わって開いたとき。
 *
 * なぜ: docs/decisions/0014
 */

import { effect } from "@preact/signals";
import { appState } from "../tabbrowser/state/store.ts";
import { dayOf, errandsOf, joinBySite, resting, sheets, tidyable } from "./ops/errands.ts";
import * as tabs from "./io/tabs.ts";
import { createShelf } from "./ui/shelf.ts";
import { easyEdge } from "./ui/edge.ts";

const PREF = "noraneko.desk.enabled";
const win = window as any;

const keeper = () => ChromeUtils.importESModule("resource://noraneko/modules/DeskKeeper.sys.mjs" as any) as any;

function start(): () => void {
  const gb = win.gBrowser;
  const look = () => errandsOf(tabs.read());
  const shelf = createShelf({
    look: () => {
      const errands = look();
      return { resting: resting(errands), tidyable: tidyable(errands) };
    },
    open: (errand) => tabs.bringBack(errand),
    close: (errand) => tabs.close(errand),
    tidy: (errands) => tabs.rest(errands),
  });
  const dropGuard = tabs.keepWindow();
  const dropEdge = easyEdge();
  // 描けることを先に確かめる。ここで転んだら、下の「しまう」は一つも動きださない
  for (const tab of gb.tabs) tabs.settle(tab);
  const stopDrawing = effect(() => {
    void appState.value;
    shelf.draw();
    tabs.markSheets(sheets(tabs.read()));
  });

  // 日が変わって開いたら、見ていた用事のほかは「続き」へ。使い続けているあいだは、夜をまたいでも動かさない
  let restoring = false, over = false;
  const morning = () => {
    restoring = false;
    const today = dayOf(Date.now());
    const last = tabs.lastDay();
    if (last && last !== today) tabs.rest(tidyable(look()));
    tabs.setDay(today);
  };
  const onRestoring = () => { restoring = true; };

  const onOpen = (e: Event) => {
    if (restoring) return;
    tabs.settle(e.target);
    // 閉じたタブが戻ってきたのなら、このあとすぐ、覚書が元のものに書き換わる
    Promise.resolve().then(() => tabs.returned(e.target));
  };
  const onSelect = () => {
    if (restoring) return;
    tabs.setDay(dayOf(Date.now()));
    // アドレスバーなどから「続き」のタブへ飛んだら、その用事ごと机に戻す
    const all = tabs.read();
    // (選んだ一枚は Firefox が先に出しているので、仲間を見る)
    const here = errandsOf(all).find((x) => x.tabs.some((t) => t.selected));
    if (here?.resting) tabs.bringBack(here, false);
  };
  const progress = {
    onLocationChange(browser: any, webProgress: any, _request: any, uri: nsIURI) {
      if (!webProgress.isTopLevel || restoring) return;
      const tab = gb.getTabForBrowser(browser);
      if (!tab) return;
      const words = tabs.searchWords(uri.spec);
      if (words) return tabs.rememberWords(tab, words); // 検索の頁は、どの用事の仲間でもない
      const all = tabs.read();
      const me = all.find((t) => t.key === tabs.keyOf(tab));
      const errand = me && !me.words ? joinBySite({ ...me, site: tabs.siteOf(uri) }, all) : null;
      if (errand) tabs.join(me!.key, errand, all.find((t) => t.errand === errand)?.words);
      shelf.draw();
    },
  };

  const strip = gb.tabContainer;
  window.addEventListener("SSWindowRestoring", onRestoring);
  window.addEventListener("SSWindowRestored", morning);
  strip.addEventListener("TabOpen", onOpen);
  strip.addEventListener("TabSelect", onSelect);
  gb.addTabsProgressListener(progress);
  // 二枚目からの窓は、この時点ではまだ SessionStore に数えられていない(窓の覚書を読むと投げる)。用意ができてから
  win.delayedStartupPromise.then(() => { if (!restoring && !over) morning(); });

  return () => {
    over = true;
    stopDrawing();
    tabs.markSheets(new Map());
    window.removeEventListener("SSWindowRestoring", onRestoring);
    window.removeEventListener("SSWindowRestored", morning);
    strip.removeEventListener("TabOpen", onOpen);
    strip.removeEventListener("TabSelect", onSelect);
    gb.removeTabsProgressListener(progress);
    dropGuard();
    dropEdge();
    shelf.remove();
  };
}

export function init(): void {
  // どの窓へ移るときも見張る。帯の無い窓でも
  keeper().keepDesks(win.gBrowser);
  // 小さな窓と、一つのアプリの窓(features/web-apps)に帯は無い
  if (!win.toolbar.visible || document.documentElement.hasAttribute("taskbartab")) return;
  Services.prefs.getDefaultBranch("").setBoolPref(PREF, true);
  // 机のタブは題が読める幅まで。入りきらなければ帯が横に流れる(細くして詰め込まない)
  Services.prefs.getDefaultBranch("").setIntPref("browser.tabs.tabMinWidth", 120);

  let stop: (() => void) | null = null;
  let leave = () => {};
  const follow = () => {
    const on = Services.prefs.getBoolPref(PREF);
    if (on && !stop) {
      stop = start();
      leave = keeper().sit(window); // 起ききってから。転んだら、番が帯に戻す
    }
    if (!on && stop) {
      stop();
      stop = null;
      leave(); // 切ったら、しまったものは全部帯に戻る
    }
  };
  Services.prefs.addObserver(PREF, follow);
  window.addEventListener("unload", () => {
    Services.prefs.removeObserver(PREF, follow);
    stop?.();
  }, { once: true });
  follow();
}

export function _metadata() {
  return { moduleName: "desk", dependencies: ["tabbrowser"], softDependencies: [] };
}
