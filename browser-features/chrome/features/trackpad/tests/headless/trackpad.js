// トラックパッド(docs/decisions/0017)。慣性そのものは画面のある窓でしか起きないので、ここでは「Gecko に渡っているか」まで。
return (async () => {
  const gb = window.gBrowser;
  const steps = [];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const check = (name, got, want) => {
    if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${name}: ${JSON.stringify(got)}(ほしいのは ${JSON.stringify(want)})`);
    steps.push(name);
  };
  const open = (title, from) => gb.addTab(`data:text/html,<title>${title}</title>`, {
    triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal(), ...(from && { openerBrowser: from.linkedBrowser }),
  });

  // 戻る先が無ければ、開いた元へ
  const home = gb.selectedTab;
  const from = open("from"), child = open("child", from);
  await sleep(800);
  gb.selectedTab = child;
  check("開いた元があるので、戻る印が出る", [gb.webNavigation.canGoBack, gHistorySwipeAnimation.canGoBack()], [false, true]);
  const swipe = (dir) => gGestureSupport.processSwipeEvent({}, dir);
  swipe("LEFT");
  check("開いた元へ移り、いまのタブは残る", [gb.selectedTab === from, child.isConnected], [true, true]);
  check("開いた元の無いタブでは、いままでどおり", gHistorySwipeAnimation.canGoBack(), false);
  swipe("LEFT");
  check("何も起きない", gb.selectedTab === from, true);
  gb.selectedTab = child;
  Services.prefs.setBoolPref("noraneko.trackpad.swipe-to-opener", false);
  check("設定で切れる", gHistorySwipeAnimation.canGoBack(), false);
  Services.prefs.clearUserPref("noraneko.trackpad.swipe-to-opener");
  gb.removeTab(from);
  await sleep(300);
  check("開いた元が閉じられていたら、戻る印は出ない", gHistorySwipeAnimation.canGoBack(), false);

  // 帯
  for (let i = 0; i < 30; i++) open(`t${i}`);
  await sleep(1500);
  const box = gb.tabContainer.arrowScrollbox, strip = box.scrollbox;
  let reached = 0;
  box.addEventListener("wheel", () => reached++);
  const u = windowUtils, scale = devicePixelRatio;
  const pan = async (dx, dy) => {
    strip.scrollTo({ left: 300, behavior: "instant" });
    await sleep(500);
    const r = strip.getBoundingClientRect();
    const x = Math.round((mozInnerScreenX + r.x + r.width / 2) * scale), y = Math.round((mozInnerScreenY + r.y + r.height / 2) * scale);
    reached = 0;
    u.sendNativeTouchpadPan(u.PHASE_BEGIN, x, y, dx, dy, 0);
    for (let i = 0; i < 8; i++) { await sleep(16); u.sendNativeTouchpadPan(u.PHASE_UPDATE, x, y, dx, dy, 0); }
    u.sendNativeTouchpadPan(u.PHASE_END, x, y, 0, 0, 0);
    await sleep(600);
    return [strip.scrollLeft > 320, reached > 0];
  };
  check("横の払いは Gecko が動かす", await pan(14, 0), [true, false]);
  check("縦の動きは、いままでどおり帯が受ける", await pan(0, 14), [true, true]);
  check("巻き棒は出ない", strip.offsetHeight - strip.clientHeight, 0);

  // 帯のほかの仕事はそのまま: 見えないタブを選べば、そこまで動く
  gb.selectedTab = gb.tabs.at(-1);
  await sleep(900);
  const seen = (tab) => { const a = tab.getBoundingClientRect(), b = strip.getBoundingClientRect(); return a.left >= b.left - 1 && a.right <= b.right + 1; };
  check("右の端のタブを選ぶと見える", seen(gb.selectedTab), true);
  gb.selectedTab = home;
  await sleep(900);
  check("左の端のタブを選ぶと見える", seen(home), true);
  return JSON.stringify({ steps });
})();
