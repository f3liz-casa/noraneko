// SPDX-License-Identifier: MPL-2.0

/**
 * サイトごとに出した同じ答えが、三つそろったそのとき、アドレスバーの中で一度だけ
 * 「どのサイトも?」と言う(docs/decisions/0022)。
 *
 * かぶさらない。待たせない。押さなければ、次のページへ行くときに消えて、もう言わない。
 * 見のがしても、設定の頁の頭に残っている。数えるのは modules/SameAnswers.sys.mts。
 */

import { createAsk } from "./ui/ask.ts";

const win = window as any;
const PREF = "noraneko.same.ask";
/** 手が止まるまで待つ(拡大は、何度か続けて押す) */
const SETTLE = 1500;

const answers = () => ChromeUtils.importESModule("resource://noraneko/modules/SameAnswers.sys.mjs" as any) as any;
const { BrowserWindowTracker } = ChromeUtils.importESModule("resource:///modules/BrowserWindowTracker.sys.mjs" as any) as any;

export function init(): void {
  Services.prefs.getDefaultBranch("").setBoolPref(PREF, true);
  if (win.PrivateBrowsingUtils.isWindowPrivate(window)) return;
  const ask = createAsk();
  if (!ask) return;

  const say = async (kind: string) => {
    // 答えは、どの窓にも知らされる。言うのは、いま使っている窓だけ
    if (!Services.prefs.getBoolPref(PREF, true) || BrowserWindowTracker.getTopWindow() !== window) return;
    const { look, sayOnce, everywhere } = answers();
    const same = await look(kind);
    if (same && sayOnce(same)) ask.show(same, () => everywhere(same));
  };

  let timer = 0;
  const unwatch = answers().watch((kind: string) => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => void say(kind), SETTLE);
  });
  // タブを選び直したときも来る。ページの中の移動(#…)でも、もう前の話
  const moved = { onLocationChange: (progress: { isTopLevel: boolean }) => progress.isTopLevel && ask.hide() };
  win.gBrowser.addProgressListener(moved);

  window.addEventListener(
    "unload",
    () => {
      window.clearTimeout(timer);
      unwatch();
      win.gBrowser?.removeProgressListener(moved);
      ask.remove();
    },
    { once: true },
  );
}

export function _metadata() {
  return { moduleName: "same-answer", dependencies: [], softDependencies: [] };
}
