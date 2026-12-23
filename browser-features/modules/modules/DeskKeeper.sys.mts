// SPDX-License-Identifier: MPL-2.0
// 「続き」のある窓を、最後の一枚が出ていくときに閉じさせない(docs/decisions/0014)。
//
// タブを別の窓やアプリの窓へ移すと、Firefox は元の窓に見えるタブが残るかだけを見て、無ければ窓ごと閉じる。
// 隠れている「続き」は数えない。移す道はいくつもあるが、どれも移る先の gBrowser の
// swapBrowsersAndCloseOther を通るので、全部の窓が共に使う class のほうに一度だけ手を入れる。

const HIDER = "noraneko-desk"; // features/desk/io/tabs.ts と同じ名前
let installed = false;

export function keepDesks(): void {
  if (installed) return;
  installed = true;
  const { Tabbrowser } = ChromeUtils.importESModule("moz-src:///browser/components/tabbrowser/Tabbrowser.sys.mjs" as any) as any;
  const { SessionStore } = ChromeUtils.importESModule("moz-src:///browser/components/sessionstore/SessionStore.sys.mjs" as any) as any;
  const swap = Tabbrowser.prototype.swapBrowsersAndCloseOther;
  Tabbrowser.prototype.swapBrowsersAndCloseOther = function (ours: any, leaving: any) {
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
