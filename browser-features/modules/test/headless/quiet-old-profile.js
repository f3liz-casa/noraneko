// 前から使っている profile。Firefox が置いた取り込みのボタンは一度だけ片づき、人が選んだものは残る(Quiet.sys.mts)
// pref browser.bookmarks.addedImportButton true
// pref signon.firefoxRelay.feature "enabled"
// pref browser.uiCustomization.state "{\"placements\":{\"widget-overflow-fixed-list\":[],\"unified-extensions-area\":[],\"nav-bar\":[\"back-button\",\"forward-button\",\"stop-reload-button\",\"customizableui-special-spring1\",\"vertical-spacer\",\"urlbar-container\",\"customizableui-special-spring2\",\"downloads-button\",\"fxa-toolbar-menu-button\",\"reset-pbm-toolbar-button\",\"unified-extensions-button\"],\"toolbar-menubar\":[\"menubar-items\"],\"TabsToolbar\":[\"tabbrowser-tabs\",\"new-tab-button\",\"customizableui-special-spring3\",\"alltabs-button\",\"smartwindow-group-tabs-button\",\"ai-window-toggle\"],\"vertical-tabs\":[],\"PersonalToolbar\":[\"import-button\",\"personal-bookmarks\"]},\"seen\":[\"reset-pbm-toolbar-button\",\"developer-button\"],\"dirtyAreaCache\":[\"nav-bar\",\"PersonalToolbar\",\"TabsToolbar\",\"vertical-tabs\"],\"currentVersion\":28,\"newElementCount\":3}"
return (async () => {
  const { prefs } = Services;
  const bar = () => CustomizableUI.getWidgetIdsInArea("PersonalToolbar").join();
  const steps = [];
  const check = (name, got, want) => {
    if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${name}: ${JSON.stringify(got)}(ほしいのは ${JSON.stringify(want)})`);
    steps.push(name);
  };
  await new Promise((r) => setTimeout(r, 500));
  check("取り込みのボタンだけが無くなる", bar(), "personal-bookmarks");
  check("印も片づく", prefs.prefHasUserValue("browser.bookmarks.addedImportButton"), false);
  check("メールマスクを使っている人は、そのまま", prefs.getStringPref("signon.firefoxRelay.feature"), "enabled");

  // 自分で戻した人のものは、次の窓でも残る
  CustomizableUI.addWidgetToArea("import-button", "PersonalToolbar", 0);
  const w = await ChromeUtils.importESModule("resource:///modules/BrowserWindowTracker.sys.mjs").BrowserWindowTracker.promiseOpenWindow({ openerWindow: window });
  await w.delayedStartupPromise;
  await new Promise((r) => setTimeout(r, 300));
  check("自分で置き直したボタンは、そのまま", bar(), "import-button,personal-bookmarks");
  w.close();
  return JSON.stringify({ steps });
})();
