// SPDX-License-Identifier: MPL-2.0

/**
 * トラックパッドで、指の感じが途切れるところをつなぐ(docs/decisions/0017)。
 *
 *   1. タブの帯: 横に払ったら、ページと同じに慣性で流れる
 *   2. 戻る: 戻る先の無いタブで二本指で戻ると、開いた元のタブへ
 *
 * 速さや重さの値は変えない(手で触って確かめていないので)。
 */

const win = window as any;
const PREF_OPENER = "noraneko.trackpad.swipe-to-opener";
const BACK = "Browser:BackOrBackDuplicate";

/**
 * Firefox の帯(arrowscrollbox)は、払いを自分で受けて届いた分だけ動かすので、指を離すと止まる。
 * 横の払いだけ渡さずにおくと、Gecko のスクロール(APZ)が慣性も引き受ける。
 * ホイールと縦の動きは、いままでどおり Firefox のもの。
 */
function glideStrip(): void {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(
    `#tabbrowser-tabs[orient="horizontal"] > #tabbrowser-arrowscrollbox::part(scrollbox) { overflow-x: scroll; scrollbar-width: none; }`,
  );
  (document as any).adoptedStyleSheets.push(sheet);
  const strip = win.gBrowser.tabContainer;
  strip.addEventListener("wheel", (e: WheelEvent) => {
    const sideways = e.deltaMode === WheelEvent.DOM_DELTA_PIXEL && Math.abs(e.deltaX) > Math.abs(e.deltaY);
    if (sideways && strip.getAttribute("orient") === "horizontal") e.stopPropagation();
  }, { capture: true, passive: true });
}

/** 開いた元のタブ。もう無ければ null */
function opener(): any {
  if (!Services.prefs.getBoolPref(PREF_OPENER, true)) return null;
  const from = win.gBrowser.selectedTab.openerTab;
  return from?.isConnected && !from.closing && from.ownerDocument === document ? from : null;
}

/** 戻る先が無ければ、開いた元へ。いまのタブは閉じない。矢印の絵も動きも Firefox のもの */
function swipeToOpener(): void {
  const { gHistorySwipeAnimation: animation, gGestureSupport: gestures } = win;
  const canGoBack = animation.canGoBack;
  animation.canGoBack = function () {
    return canGoBack.call(this) || !!opener();
  };
  const process = gestures.processSwipeEvent;
  gestures.processSwipeEvent = function (event: any, dir: string) {
    const way = dir.toLowerCase();
    const toward = animation.isLTR ? way : ({ left: "right", right: "left" } as Record<string, string>)[way] ?? way;
    if (this._getCommand(event, ["swipe", toward]) === BACK && !canGoBack.call(animation)) {
      const from = opener();
      if (from) win.gBrowser.selectedTab = from;
      return;
    }
    process.call(this, event, dir);
  };
}

export function init(): void {
  if (!win.toolbar.visible) return;
  Services.prefs.getDefaultBranch("").setBoolPref(PREF_OPENER, true);
  glideStrip();
  if (win.gGestureSupport?.processSwipeEvent && win.gHistorySwipeAnimation?.canGoBack) swipeToOpener();
}

export function _metadata() {
  return { moduleName: "trackpad", dependencies: ["tabbrowser"], softDependencies: [] };
}
