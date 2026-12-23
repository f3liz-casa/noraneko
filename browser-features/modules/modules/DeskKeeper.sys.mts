// SPDX-License-Identifier: MPL-2.0
// 「続き」のある窓を、最後の一枚が出ていくときに閉じさせない(docs/decisions/0014)。
//
// タブを別の窓やアプリの窓へ移すと、Firefox は元の窓に見えるタブが残るかだけを見て、無ければ窓ごと閉じる。
// 隠れている「続き」は数えない。移す道はいくつもあるが、どれも移る先の gBrowser の
// swapBrowsersAndCloseOther を通るので、それを持っている class のほうに一度だけ手を入れる。
// Firefox のタブなら class は全部の窓で一つ、移植版(noraneko.tabbrowser.port)なら窓ごとに一つ。

const HIDER = "noraneko-desk"; // features/desk/io/tabs.ts と同じ名前
const kept = new WeakSet<object>();

/** その窓の gBrowser へ、よその窓からタブが移ってくるときを見張る */
export function keepDesks(gBrowser: any): void {
  let home = gBrowser;
  while (home && !Object.hasOwn(home, "swapBrowsersAndCloseOther")) home = Object.getPrototypeOf(home);
  if (!home || kept.has(home)) return;
  kept.add(home);
  const { SessionStore } = ChromeUtils.importESModule("moz-src:///browser/components/sessionstore/SessionStore.sys.mjs" as any) as any;
  const swap = home.swapBrowsersAndCloseOther;
  home.swapBrowsersAndCloseOther = function (ours: any, leaving: any) {
    try {
      const { gBrowser, BROWSER_NEW_TAB_URL } = leaving.ownerDocument.defaultView;
      const resting = gBrowser.tabs.some((t: any) => t.hidden && SessionStore.getCustomTabValue(t, "hiddenBy") === HIDER);
      if (resting && gBrowser.visibleTabs.every((t: any) => t === leaving)) gBrowser.addTrustedTab(BROWSER_NEW_TAB_URL);
    } catch (e) {
      console.error("[noraneko-desk] 窓を残せなかった:", e);
    }
    return swap.call(this, ours, leaving);
  };
}
