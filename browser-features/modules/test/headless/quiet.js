// ブラウザのほうから声をかけないこと(Quiet.sys.mts、docs/decisions/0012)
return (async () => {
  const { QUIET, QUIET_PROVIDERS, applyQuiet } = ChromeUtils.importESModule("resource://noraneko/modules/Quiet.sys.mjs");
  const defaults = Services.prefs.getDefaultBranch("");
  const branch = "browser.newtabpage.activity-stream.asrouter.providers.";
  const wrong = QUIET.filter(({ pref, value }) => defaults.getPrefType(pref) !== 0 && defaults.getBoolPref(pref) !== value).map((q) => q.pref);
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
  const account = document.getElementById("fxa-toolbar-menu-button");
  return JSON.stringify({ gone, messages, accountShown: !!account && account.getBoundingClientRect().width > 0 });
})();
