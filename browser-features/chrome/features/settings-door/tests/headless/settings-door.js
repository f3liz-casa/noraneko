// メニューの「設定」の行き先。noraneko の設定。切った人には、Firefox の設定画面(docs/decisions/0026)
return (async () => {
  const steps = [];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const at = () => gBrowser.selectedBrowser.currentURI.spec;
  const until = async (name, want) => {
    for (let i = 0; i < 100 && !at().startsWith(want); i++) await sleep(50);
    if (!at().startsWith(want)) throw new Error(`${name}: ${at()}`);
    steps.push(name);
  };
  const blank = async () => {
    while (gBrowser.tabs.length > 1) gBrowser.removeTab(gBrowser.tabs.at(-1));
    gBrowser.selectedTab = gBrowser.addTab("about:blank", { triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal() });
    await sleep(200);
  };
  const menu = () => document.getElementById("menu_preferences").doCommand();
  const app = async () => {
    await PanelUI.show();
    const button = PanelMultiView.getViewNode(document, "appMenu-settings-button");
    for (let i = 0; i < 40 && !button.getBoundingClientRect().height; i++) await sleep(50);
    button.doCommand();
  };
  await blank();
  menu();
  await until("はじめから、メニューバーの「設定」で noraneko の設定", "about:nora:settings");
  const tab = gBrowser.selectedTab;
  gBrowser.selectedBrowser.contentWindow.location.hash = "often";
  gBrowser.selectedTab = gBrowser.tabs[0];
  await app();
  await until("三本線の「設定」からも", "about:nora:settings#often");
  if (gBrowser.selectedTab !== tab) throw new Error("もう開いているのに、二つめのタブが開いた");
  steps.push("もう開いていれば、そのタブの、見ていた所へ");
  window.openPreferences("privacy-permissions-block-popups");
  // 着く先の名前(#privacy か #permissionsData か)は Firefox が決める。通りすぎる途中のこともある
  await until("場所を決めて来るものは、Firefox へ", "about:preferences#");
  await blank();
  Services.prefs.setBoolPref("noraneko.settings.menu", false);
  menu();
  await until("切った人には、Firefox の設定画面", "about:preferences");
  // どちらの設定からも、もう片方へ行ける(noraneko の側は settings-chapters.js が見る)
  const entry = () => gBrowser.selectedBrowser.contentDocument?.querySelector("#category-nora-link");
  for (let i = 0; i < 100 && !entry(); i++) await sleep(50);
  if (!entry()) throw new Error("Firefox の設定画面に、noraneko の設定への入口が無い");
  steps.push("Firefox の設定画面にも、noraneko の設定への入口がある");
  await blank();
  Services.prefs.setBoolPref("noraneko.settings.menu", true);
  menu();
  await until("入れ直すと、また noraneko の設定", "about:nora:settings");
  Services.prefs.clearUserPref("noraneko.settings.menu");
  return JSON.stringify({ steps });
})();
