// 前から使っている profile。Firefox が自分で書いた並びだけが、一度だけ片づく(Sidebar.sys.mts の lighten と letGo)
// pref sidebar.visibility "hide-on-close"
// pref sidebar.main.tools "opentabs,bookmarks,aichat,history,syncedtabs,passwords"
// pref sidebar.newTool.migration.passwords "{\"visibilityPref\":\"browser.contextual-password-manager.enabled\",\"alreadyShown\":true}"
// pref sidebar.backupState "{\"command\":\"\",\"panelOpen\":false,\"launcherWidth\":40,\"launcherExpanded\":false,\"userLauncherVisible\":true}"
// pref browser.toolbarbuttons.introduced.sidebar-button true
// pref browser.uiCustomization.state "{\"placements\":{\"widget-overflow-fixed-list\":[],\"unified-extensions-area\":[],\"nav-bar\":[\"sidebar-button\",\"back-button\",\"forward-button\",\"stop-reload-button\",\"customizableui-special-spring1\",\"vertical-spacer\",\"urlbar-container\",\"customizableui-special-spring2\",\"downloads-button\",\"fxa-toolbar-menu-button\",\"reset-pbm-toolbar-button\",\"unified-extensions-button\"],\"toolbar-menubar\":[\"menubar-items\"],\"TabsToolbar\":[\"tabbrowser-tabs\",\"new-tab-button\",\"customizableui-special-spring3\",\"alltabs-button\",\"smartwindow-group-tabs-button\",\"ai-window-toggle\"],\"vertical-tabs\":[],\"PersonalToolbar\":[\"personal-bookmarks\"]},\"seen\":[\"reset-pbm-toolbar-button\",\"developer-button\"],\"dirtyAreaCache\":[\"nav-bar\",\"TabsToolbar\",\"vertical-tabs\"],\"currentVersion\":28,\"newElementCount\":3}"
return (async () => {
  const { prefs } = Services;
  const { lighterTools } = ChromeUtils.importESModule("resource://noraneko/modules/Sidebar.sys.mjs");
  const steps = [];
  const check = (name, got, want) => {
    if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${name}: ${JSON.stringify(got)}(ほしいのは ${JSON.stringify(want)})`);
    steps.push(name);
  };
  check("ボタンは無く、ほかの並びはそのまま", CustomizableUI.getWidgetIdsInArea("nav-bar").slice(0, 4), ["back-button", "forward-button", "stop-reload-button", "customizableui-special-spring1"]);
  check("列も無い", [document.getElementById("sidebar-container").hidden, prefs.getStringPref("sidebar.visibility")], [true, "hide-launcher"]);
  check("中身は栞と履歴だけ", prefs.getStringPref("sidebar.main.tools"), "bookmarks,history");
  check("二度目は無い", prefs.getBoolPref("noraneko.sidebar.settled"), true);

  check("人が一つでも外した並びは、そのまま", lighterTools("bookmarks,aichat,history"), null);
  check("まだ書かれていないなら、何もしない", lighterTools(""), null);
  check("拡張のサイドバーは残る", lighterTools("aichat,syncedtabs,history,bookmarks,passwords,tree@example"), "bookmarks,history,tree@example");

  // 自分で戻した人のものは、次の窓でも残る
  CustomizableUI.addWidgetToArea("sidebar-button", "nav-bar", 0);
  const w = await ChromeUtils.importESModule("resource:///modules/BrowserWindowTracker.sys.mjs").BrowserWindowTracker.promiseOpenWindow({ openerWindow: window });
  await w.delayedStartupPromise;
  await new Promise((r) => setTimeout(r, 300));
  check("自分で置き直したボタンは、そのまま", !!CustomizableUI.getPlacementOfWidget("sidebar-button"), true);
  w.close();
  return JSON.stringify({ steps });
})();
