// SPDX-License-Identifier: MPL-2.0

/**
 * サイトごとに出した同じ答えが、三つそろったそのとき、小さな吹き出しで一度だけ
 * 「ほかのサイトも、そうする?」と聞く(docs/decisions/0022)。
 *
 * 焦点は取らない。ほかの所を押すか、次のページへ行けば閉じて、もう聞かない。
 * 見のがしても、設定の頁の頭に残っている。数えるのは modules/SameAnswers.sys.mts。
 */

import { openAsk } from "./ui/ask.ts";

const win = window as any;
const PREF = "noraneko.same.ask";
/** 手が止まるまで待つ(拡大は、何度か続けて押す) */
const SETTLE = 1500;

const answers = () => ChromeUtils.importESModule("resource://noraneko/modules/SameAnswers.sys.mjs" as any) as any;
const { BrowserWindowTracker } = ChromeUtils.importESModule("resource:///modules/BrowserWindowTracker.sys.mjs" as any) as any;

/** ほかの一枚が開いている、字を打っている、全画面で見ている。そのあいだは待つ */
const busy = () =>
  win.fullScreen || win.gURLBar.focused ||
  [...document.querySelectorAll("panel, menupopup")].some((p) => ["open", "showing"].includes((p as any).state));

export function init(): void {
  Services.prefs.getDefaultBranch("").setBoolPref(PREF, true);
  if (win.PrivateBrowsingUtils.isWindowPrivate(window) || !win.toolbar.visible) return;

  let timer = 0;
  let close: (() => void) | null = null;

  const say = async (kind: string): Promise<void> => {
    // 答えは、どの窓にも知らされる。聞くのは、いま使っている窓だけ
    if (!Services.prefs.getBoolPref(PREF, true) || BrowserWindowTracker.getTopWindow() !== window) return;
    if (busy()) return later(kind);
    const { look, sayOnce, everywhere, leave } = answers();
    const same = await look(kind);
    if (same && sayOnce(same)) close = openAsk(same, { yes: () => everywhere(same), no: () => leave(same) });
  };
  const later = (kind: string): void => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => void say(kind), SETTLE);
  };
  const stop = (): void => {
    window.clearTimeout(timer);
    close?.();
    close = null;
  };

  const unwatch = answers().watch(later);
  // タブを選び直したときも来る。同じ頁の中で動いただけ(#…、書き換え)なら、まだその話
  const moved = {
    onLocationChange: (progress: { isTopLevel: boolean }, _request: unknown, _uri: unknown, flags: number) => {
      if (progress.isTopLevel && !(flags & Ci.nsIWebProgressListener.LOCATION_CHANGE_SAME_DOCUMENT)) stop();
    },
  };
  win.gBrowser.addProgressListener(moved);

  window.addEventListener(
    "unload",
    () => {
      stop();
      unwatch();
      win.gBrowser?.removeProgressListener(moved);
    },
    { once: true },
  );
}

export function _metadata() {
  return { moduleName: "same-answer", dependencies: [], softDependencies: [] };
}
