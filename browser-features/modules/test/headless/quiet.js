// ブラウザのほうから声をかけないこと(docs/decisions/0012)と、AI がはじめから切れていること(0024)。どちらも Quiet.sys.mts

// Firefox の「AI」の頁が、自分で言う状態。はじめは翻訳のほか全部止まっていて、人が入れたら入り、また切れる
async function aiPane() {
  const until = async (name, get) => {
    let v;
    for (let i = 0; i < 100 && !(v = get()); i++) await new Promise((r) => setTimeout(r, 50));
    if (!v) throw new Error(`${name}: 待っても来なかった`);
    return v;
  };
  Services.prefs.setBoolPref("browser.translations.enable", true); // 試験の道具(Marionette)が切っている
  const tab = gBrowser.addTab("about:preferences#ai", { triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal() });
  gBrowser.selectedTab = tab;
  const doc = () => tab.linkedBrowser.contentDocument;
  await until("AI の頁", () => doc()?.querySelector("#aiControlSidebarChatbotSelect"));
  const get = (id) => tab.linkedBrowser.contentWindow.Preferences.getSetting(`aiControl${id}`);
  const ids = ["Translations", "PdfjsAltText", "SmartTabGroups", "LinkPreviewKeyPoints", "SpeechRecognition", "GeneratedWidgets", "SidebarChatbot", "SmartWindow"];
  const state = () => Object.fromEntries(ids.map((id) => [id, get(`${id}Select`).value]));
  const before = state();
  const on = ids.filter((id) => before[id] !== "blocked");
  if (get("DefaultToggle").value !== true || on.join() !== "Translations") throw new Error(`AI が切れていない: ${JSON.stringify(before)}`);
  const shown = () => !!window.SidebarController.toolsAndExtensions?.get("viewGenaiChatSidebar") && Services.prefs.getBoolPref("browser.ml.chat.enabled");
  if (shown()) throw new Error("サイドバーに、チャットがある");
  const touched = () => Services.prefs.getChildList("browser.").concat(Services.prefs.getChildList("pdfjs."), Services.prefs.getChildList("extensions.ml.")).filter((p) => Services.prefs.prefHasUserValue(p));
  const had = new Set(touched());
  // 一つだけ入れる。ほかは止まったまま
  get("SidebarChatbotSelect").userChange("available");
  await until("チャットだけ入る", () => get("SidebarChatbotSelect").value === "available" && Services.prefs.getBoolPref("browser.ml.chat.enabled"));
  const one = state();
  if (ids.filter((id) => one[id] !== "blocked").sort().join() !== "SidebarChatbot,Translations") throw new Error(`ほかまで動いた: ${JSON.stringify(one)}`);
  // もう一度起動しても(表をもう一度当てても)、入れたものは残る
  applyAgain();
  if (!Services.prefs.getBoolPref("browser.ml.chat.enabled")) throw new Error("入れたものが、切れた");
  // 全部入れることもできる
  get("DefaultToggle").userChange(false);
  await until("全部入る", () => get("DefaultToggle").value === false && Object.values(state()).every((v) => v !== "blocked"));
  for (const pref of touched()) if (!had.has(pref)) Services.prefs.clearUserPref(pref);
  gBrowser.removeTab(tab);
  return { before, one };
}
const applyAgain = () => ChromeUtils.importESModule("resource://noraneko/modules/Quiet.sys.mjs").applyQuiet();
return (async () => {
  const { AI_OFF, QUIET, QUIET_PROVIDERS, applyQuiet } = ChromeUtils.importESModule("resource://noraneko/modules/Quiet.sys.mjs");
  const defaults = Services.prefs.getDefaultBranch("");
  const branch = "browser.newtabpage.activity-stream.asrouter.providers.";
  const read = (pref, value) => (typeof value === "string" ? defaults.getStringPref(pref) : defaults.getBoolPref(pref));
  const wrong = QUIET.filter(({ pref, value }) => defaults.getPrefType(pref) !== 0 && read(pref, value) !== value).map((q) => q.pref);
  // AI のほうは、pref が無くなっていても落とす。黙って入ったままになるのがいちばん困る
  wrong.push(...AI_OFF.filter(({ pref, value }) => defaults.getPrefType(pref) === 0 || read(pref, value) !== value).map((q) => q.pref));
  if (wrong.length) throw new Error(`効いていない: ${wrong.join(", ")}`);
  for (const name of QUIET_PROVIDERS) {
    const json = defaults.getStringPref(branch + name, "");
    if (json && JSON.parse(json).enabled) throw new Error(`口が開いている: ${name}`);
  }
  // 人が選んだ値は、もう一度当てても残る
  const pref = "browser.ml.chat.menu";
  Services.prefs.setBoolPref(pref, true);
  const gone = applyQuiet();
  const kept = Services.prefs.getBoolPref(pref);
  Services.prefs.clearUserPref(pref);
  if (!kept) throw new Error("人が選んだ値を上書きした");
  const { ASRouter } = ChromeUtils.importESModule("resource:///modules/asrouter/ASRouter.sys.mjs");
  await ASRouter.waitForInitialized;
  await ASRouter.loadMessagesFromAllProviders();
  const messages = ASRouter.state.messages.length;
  if (messages) throw new Error(`声かけが ${messages} 件読まれている`);
  // メニューを開いても、ログインのお願いが無い
  const menu = document.getElementById("PanelUI-menu-button");
  menu.click();
  const promo = await new Promise((resolve) => {
    let n = 0;
    const id = setInterval(() => {
      const link = document.getElementById("appMenu-fxa-sign-in-promo-link");
      if ((link && document.getElementById("appMenu-popup")?.state === "open") || ++n > 80) (clearInterval(id), resolve(link));
    }, 100);
  });
  if (!promo) throw new Error("メニューを見られなかった(帯の名前が変わったかもしれない)");
  if (promo.checkVisibility()) throw new Error("メニューに、ログインのお願いが出ている");
  document.getElementById("appMenu-popup").hidePopup();
  const ai = await aiPane();
  const account = document.getElementById("fxa-toolbar-menu-button");
  return JSON.stringify({ gone, ai, messages, accountShown: !!account && account.getBoundingClientRect().width > 0 });
})();
