// 困ったときの起動(トラブルシューティングモード)では、猫も寝る(docs/decisions/0021)
// env MOZ_SAFE_MODE_RESTART 1
// pref noraneko.drops.installed "{\"0f8a6c2e-1b3d-4e5f-8a9b-0c1d2e3f4a5b\":{\"name\":\"sample\",\"ids\":[\"sample@example\"],\"files\":[\"sample.xpi\"],\"versions\":[\"1.0.0\"],\"actors\":[],\"deps\":[],\"at\":0}}"
return (async () => {
  const { prefs, appinfo } = Services;
  const sys = Services.scriptSecurityManager.getSystemPrincipal();
  const gb = window.gBrowser;
  const steps = [];
  const check = (name, got, want) => {
    if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${name}: ${JSON.stringify(got)}(ほしいのは ${JSON.stringify(want)})`);
    steps.push(name);
  };
  const until = async (name, f) => {
    for (let i = 0; i < 80; i++) {
      const v = f();
      if (v) return v;
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error(`${name}: 8 秒待っても来なかった`);
  };

  // 寝ているもの
  check("困ったときの起動", appinfo.inSafeMode, true);
  check("機能は起きていない", [typeof window.noraneko, document.querySelectorAll("[id^=nora-]").length], ["undefined", 0]);
  const { getStartupReport, listDrops } = ChromeUtils.importESModule("resource://noraneko/modules/Drops.sys.mjs");
  check("drop も起きていないが、一覧には居る", [getStartupReport().entries, Object.keys(listDrops()).length], [{}, 1]);
  const about = (what) => Cc[`@mozilla.org/network/protocol/about;1?what=${what}`].getService(Ci.nsIAboutModule).getChromeURI(Services.io.newURI(`about:${what}`)).spec;
  const { isRegistered } = ChromeUtils.importESModule("resource://noraneko/modules/NoraActors.sys.mjs");
  await until("設定の頁に入る役は居る", () => isRegistered("NoraAboutPreferences"));
  check("新しいタブは Firefox のもので、入る役も居ない", [about("newtab").includes("noraneko"), isRegistered("NoraNewtab")], [false, false]);

  // 起きたままのもの。寝たせいで、人の設定が動かないように
  check("声はかけない", prefs.getBoolPref("browser.urlbar.suggest.trending"), false);
  check("サイドバーの並びは変わらない", [prefs.getStringPref("sidebar.visibility"), CustomizableUI.getPlacementOfWidget("sidebar-button")], ["hide-launcher", null]);

  // しまったタブは帯に戻る
  const tab = gb.addTab("data:text/html;charset=utf-8,<title>宿</title>", { triggeringPrincipal: sys });
  await until("開く", () => tab.label === "宿" && !tab.hasAttribute("busy"));
  gb.hideTab(tab, "noraneko-desk");
  await ChromeUtils.importESModule("moz-src:///browser/components/sessionstore/TabStateFlusher.sys.mjs").TabStateFlusher.flushWindow(window);
  const memo = SessionStore.getWindowState(window);
  check("覚書に、しまったタブがある", memo.windows[0].tabs.filter((t) => t.hidden && t.entries.length).length, 1);
  const w = await ChromeUtils.importESModule("resource:///modules/BrowserWindowTracker.sys.mjs").BrowserWindowTracker.promiseOpenWindow({ openerWindow: window });
  await w.delayedStartupPromise;
  SessionStore.setWindowState(w, memo, true);
  await until("しまったタブも、帯にある", () => w.gBrowser.tabs.length === 2 && w.gBrowser.visibleTabs.length === 2);
  steps.push("しまったタブも、帯にある");
  w.close();

  // 設定は開ける。いまどうなっているかは、そこで言う。drop もここから外せる
  for (const url of ["about:nora:settings", "about:nora:drops"]) {
    const at = gb.addTab(url, { triggeringPrincipal: sys });
    gb.selectedTab = at;
    await until(`${url} で、休んでいると言う`, () => at.linkedBrowser.contentDocument?.querySelector("[data-resting]")?.textContent.length > 10);
    steps.push(`${url} で、休んでいると言う`);
  }
  return JSON.stringify({ steps });
})();
