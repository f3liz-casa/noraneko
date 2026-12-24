// ブラウザのほうから声をかけないこと(docs/decisions/0012)と、AI がはじめから切れていること(0024)。どちらも Quiet.sys.mts
// 試験の道具(Marionette)は、静かに試せるように既定値を自分で書き換える。それでは人の見る姿にならないので、切っておく
// pref remote.prefs.recommended false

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

// 既定値を置いただけでは分からないもの。人の値が無いときに、Firefox 自身がどう答えるか
async function stillQuiet() {
  const { prefs } = Services;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const without = (pref) => prefs.prefHasUserValue(pref) && prefs.clearUserPref(pref); // 試験の道具が置いた値をどける
  without("browser.shell.checkDefaultBrowser");
  if (window.getShellService().shouldCheckDefaultBrowser) throw new Error("既定のブラウザーにするか、聞きにいく");
  const { DefaultBrowserCheck } = ChromeUtils.importESModule("moz-src:///browser/components/DefaultBrowserCheck.sys.mjs");
  if (await DefaultBrowserCheck.willCheckDefaultBrowser(false)) throw new Error("起動のときに、既定のブラウザーの一枚が出る");

  if (ChromeUtils.importESModule("resource://pdf.js/PdfJsFeaturesNotification.sys.mjs").PdfJsFeaturesNotification.isEligible()) throw new Error("PDF に、新しくなったお知らせの帯が出る");
  if (ChromeUtils.importESModule("resource://gre/modules/LoginHelper.sys.mjs").LoginHelper.showAutoCompleteImport) throw new Error("ログインの欄に、取り込みのお願いが出る");

  // メールマスク。入れた人には出ることまで見る(見張りが、いつも空を見ているだけにならないように)
  const { FirefoxRelay } = ChromeUtils.importESModule("resource://gre/modules/FirefoxRelay.sys.mjs");
  const lists = ["signon.firefoxRelay.allowListForFirstOffer", "signon.firefoxRelay.denyListForFutureOffers"];
  for (const pref of lists) prefs.setBoolPref(pref, false); // 遠くの表を待たない
  const offer = () => FirefoxRelay.autocompleteItemsAsync({ origin: "https://example.com", scenarioName: "SignUpFormScenario", hasInput: false });
  const masks = [(await offer()).length];
  FirefoxRelay.markAsAvailable();
  masks.push((await offer()).length);
  prefs.clearUserPref("signon.firefoxRelay.feature");
  lists.forEach((pref) => prefs.clearUserPref(pref));
  if (masks.join() !== "0,1") throw new Error(`メールマスクの紹介: ${masks}`);

  // ブックマークバー。取り込みのボタンも、代わりの一言も無い。一つ入れれば、帯が出る
  const { PlacesUtils } = ChromeUtils.importESModule("resource://gre/modules/PlacesUtils.sys.mjs");
  const bar = document.getElementById("PersonalToolbar");
  const back = gBrowser.selectedTab;
  const blank = gBrowser.addTab("about:newtab", { triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal() });
  gBrowser.selectedTab = blank;
  await wait(800);
  if (CustomizableUI.getPlacementOfWidget("import-button")) throw new Error("取り込みのボタンが置いてある");
  const had = await PlacesUtils.bookmarks.fetch({ parentGuid: PlacesUtils.bookmarks.toolbarGuid, index: 0 });
  if (had) throw new Error("試験のはじめから、ブックマークが入っている");
  const heights = [bar.getBoundingClientRect().height];
  const added = await PlacesUtils.bookmarks.insert({ parentGuid: PlacesUtils.bookmarks.toolbarGuid, url: "https://example.com/", title: "x" });
  await wait(800);
  heights.push(bar.getBoundingClientRect().height);
  await PlacesUtils.bookmarks.remove(added.guid);
  gBrowser.selectedTab = back;
  gBrowser.removeTab(blank);
  if (heights[0] !== 0 || !(heights[1] > 10)) throw new Error(`ブックマークバーの高さ: ${heights}`);

  // メニューの札。行はあって、札だけが無い
  const menu = document.getElementById("tabContextMenu");
  menu.openPopup(gBrowser.selectedTab, "after_start", 0, 0, true, false, new MouseEvent("contextmenu", { bubbles: true }));
  await wait(500);
  document.getElementById("context_moveTabOptions").openMenu(true); // 札の付く行は、この中
  await wait(500);
  const marked = [...menu.querySelectorAll("menuitem[badge]")].filter((item) => item.getBoundingClientRect().width);
  const drawn = () => marked.filter((item) => !["", "none"].includes(getComputedStyle(item, "::after").content)).map((item) => item.id);
  const sheet = document.adoptedStyleSheets.find((s) => [...s.cssRules].some((r) => r.selectorText === "menuitem[badge]::after"));
  const badges = [drawn()];
  sheet.disabled = true; // 外せば見えることまで
  badges.push(drawn());
  sheet.disabled = false;
  menu.hidePopup();
  if (!marked.length) throw new Error("札の付いた行が無い(Firefox が札をやめたなら、quiet.css の一つめは要らない)");
  if (badges[0].length || badges[1].length !== marked.length) throw new Error(`札: ${JSON.stringify(badges)}`);
  return { masks, heights, marked: badges[1] };
}
const applyAgain = () => ChromeUtils.importESModule("resource://noraneko/modules/Quiet.sys.mjs").applyQuiet();
return (async () => {
  const { AI_OFF, QUIET, QUIET_PROVIDERS, applyQuiet } = ChromeUtils.importESModule("resource://noraneko/modules/Quiet.sys.mjs");
  const defaults = Services.prefs.getDefaultBranch("");
  const branch = "browser.newtabpage.activity-stream.asrouter.providers.";
  const read = (pref, value) => ({ string: () => defaults.getStringPref(pref), number: () => defaults.getIntPref(pref), boolean: () => defaults.getBoolPref(pref) })[typeof value]();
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
  const still = await stillQuiet();
  const ai = await aiPane();
  const account = document.getElementById("fxa-toolbar-menu-button");
  return JSON.stringify({ gone, ai, still, messages, accountShown: !!account && account.getBoundingClientRect().width > 0 });
})();
