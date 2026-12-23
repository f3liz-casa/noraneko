// サイドバーは、呼んだら一枚だけ(Sidebar.sys.mts、docs/decisions/0019)
return (async () => {
  const steps = [];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const check = (name, got, want) => {
    if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${name}: ${JSON.stringify(got)}(ほしいのは ${JSON.stringify(want)})`);
    steps.push(name);
  };
  const { prefs } = Services;
  const visibility = () => prefs.getStringPref("sidebar.visibility");
  const turn = async (vertical) => (prefs.setBoolPref("sidebar.verticalTabs", vertical), await sleep(700));
  const choose = async (value) => (prefs.setStringPref("sidebar.visibility", value), await sleep(400));
  const button = () => !!CustomizableUI.getPlacementOfWidget("sidebar-button");
  const column = () => !document.getElementById("sidebar-container").hidden;
  const upright = () => gBrowser.tabContainer.getAttribute("orient") === "vertical";

  check("ふだんは、ボタンも列も一枚も無い", [button(), column(), SidebarController.isOpen], [false, false, false]);
  check("中身は栞と履歴だけ", prefs.getStringPref("sidebar.main.tools"), "bookmarks,history");
  check("Firefox に、人の値として書かれていない", ["sidebar.main.tools", "sidebar.visibility"].filter((p) => prefs.prefHasUserValue(p)), []);

  // キーと同じ入口で、列を通らずに一枚だけ
  await SidebarController.toggle("viewBookmarksSidebar");
  check("栞が一枚だけ開く", [SidebarController.isOpen, column()], [true, false]);
  check("題の所から移れるのは、履歴と設定だけ", (await SidebarController.getRevampSwitcherItems()).map((i) => i.view), ["viewBookmarksSidebar", "viewHistorySidebar", "viewCustomizeSidebar"]);
  await SidebarController.toggle("viewBookmarksSidebar");
  check("もう一度で消える", SidebarController.isOpen, false);

  await SidebarController.show("viewHistorySidebar");
  await sleep(500);
  const history = SidebarController.browser.contentDocument.querySelector("sidebar-history");
  check("履歴の一枚に、取り込みのお願いが無い", [!!history?.shadowRoot, history.controller.shouldShowImportBanner], [true, false]);
  SidebarController.hide();

  // 縦のタブ。ボタンが無くても使える
  await turn(true);
  check("縦になり、タブが見える", [upright(), column(), button()], [true, true, false]);
  await turn(false);
  check("横に戻しても、列は残らない", [upright(), column(), visibility(), button()], [false, false, "hide-launcher", false]);

  // 列を出したい人。出し入れのボタンも一緒に来る
  await choose("hide-on-close");
  check("列を選ぶと、ボタンも来る", [column(), button()], [true, true]);
  await turn(true);
  await turn(false);
  check("縦と行き来しても、選んだまま", [visibility(), column()], ["hide-on-close", true]);
  CustomizableUI.removeWidgetFromArea("sidebar-button");
  await sleep(400);
  check("ボタンを外すと、列も片づく", [visibility(), column()], ["hide-launcher", false]);

  // タブごと隠す選びかた
  await turn(true);
  await choose("hide-sidebar");
  check("タブを隠す人には、出すボタンが来る", button(), true);
  CustomizableUI.removeWidgetFromArea("sidebar-button");
  await sleep(400);
  check("ボタンを外しても、縦のまま。タブは見える", [upright(), visibility(), column()], [true, "always-show", true]);

  // 二枚目の窓
  const { BrowserWindowTracker } = ChromeUtils.importESModule("resource:///modules/BrowserWindowTracker.sys.mjs");
  const w = await BrowserWindowTracker.promiseOpenWindow({ openerWindow: window });
  await w.delayedStartupPromise;
  await sleep(500);
  check("二枚目の窓も縦で、ボタンは無い", [w.gBrowser.tabContainer.getAttribute("orient"), w.document.getElementById("sidebar-button")?.isConnected ?? false], ["vertical", false]);
  w.close();
  await turn(false);

  // 「初期状態に戻す」でも、ボタンは出てこない
  CustomizableUI.reset();
  await sleep(500);
  check("初期の並びにも、ボタンは無い", button(), false);
  return JSON.stringify({ steps });
})();
