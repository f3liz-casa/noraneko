// SPDX-License-Identifier: MPL-2.0
// 机(features/desk)の外に居る番。しまったタブを、無くさせない。
//
//   mindDesk … 机の居ない窓では、しまったタブを帯に戻す(docs/decisions/0021)
//   keepDesks … 「続き」のある窓を、最後の一枚が出ていくときに閉じさせない(docs/decisions/0014)

const HIDER = "noraneko-desk"; // features/desk/io/tabs.ts と同じ名前
/** 機能が起きそろうのを、窓が戻ってからどれだけ待つか(ms) */
const PATIENCE = 10_000;

const sitting = new WeakSet<object>();

function bringOut(window: any): void {
  const { gBrowser, SessionStore } = window;
  const away = gBrowser.tabs.filter((t: any) => t.hidden && SessionStore.getCustomTabValue(t, "hiddenBy") === HIDER);
  for (const tab of away) gBrowser.showTab(tab);
}

/** 机が窓に着いた。「続き」から出せるので、隠しておいてよい。返り値は、机を切るときに呼ぶ */
export function sit(window: object): () => void {
  sitting.add(window);
  return () => {
    sitting.delete(window);
    bringOut(window);
  };
}

/**
 * 窓ができたときから見る。机が着かない窓(転んだ、切ってある、猫が寝ている)のタブは、隠れたままにしない。
 * awake は、機能が起きそろう約束。来ないこともあるので、窓が戻ってから PATIENCE で見切る。
 * 見切ったあとに机が着いても、しまったものが帯に出ているだけで、何も無くならない。
 */
export function mindDesk(window: any, awake: Promise<unknown>): void {
  let waited = false;
  const look = () => {
    if (waited && !sitting.has(window)) bringOut(window);
  };
  const enough = () => {
    waited = true;
    look();
  };
  awake.then(enough, enough);
  // 窓の中身は、あとから戻ることもある(「以前のセッションを復元」)
  window.addEventListener("SSWindowRestored", () => {
    look();
    if (!waited) window.setTimeout(enough, PATIENCE);
  });
}

// タブを別の窓やアプリの窓へ移すと、Firefox は元の窓に見えるタブが残るかだけを見て、無ければ窓ごと閉じる。
// 隠れている「続き」は数えない。移す道はいくつもあるが、どれも移る先の gBrowser の
// swapBrowsersAndCloseOther を通るので、それを持っている class のほうに一度だけ手を入れる。
// Firefox のタブなら class は全部の窓で一つ、移植版(noraneko.tabbrowser.port)なら窓ごとに一つ。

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
