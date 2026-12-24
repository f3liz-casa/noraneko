// 三本線のメニューの項目(docs/decisions/0026)。Firefox の並びのまま、三つだけ違う
// 試験の道具(Marionette)は既定値を自分で書き換える(翻訳を切るなど)。人の見る姿にならないので、切っておく
// pref remote.prefs.recommended false
return (async () => {
  const steps = [];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (name, get) => {
    let v;
    for (let i = 0; i < 100 && !(v = get()); i++) await sleep(50);
    if (!v) throw new Error(`${name}: 待っても来なかった`);
    return v;
  };
  const check = (name, ok, seen) => {
    if (!ok) throw new Error(`${name}: ${JSON.stringify(seen)}`);
    steps.push(name);
  };
  const popup = () => document.getElementById("appMenu-popup");
  const close = async () => {
    PanelUI.hide();
    await until("板が閉じる", () => popup().state === "closed");
  };
  const open = async () => {
    if (popup().state !== "closed") await close();
    PanelUI.show();
    await until("板が開く", () => popup().state === "open");
  };
  const seen = (n) => !!n && n.checkVisibility() && n.getBoundingClientRect().height > 0;
  const rows = () => [...document.getElementById("appMenu-mainView").querySelectorAll("toolbarbutton, toolbarseparator, toolbaritem")]
    .filter((n) => seen(n) && !n.parentNode.closest("toolbaritem")).map((n) => n.id || "---");
  const reopen = () => document.getElementById("nora-menu-reopen-tab");
  const page = (title) => {
    const tab = gBrowser.addTab(`data:text/html;charset=utf-8,<title>${title}</title>`, { triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal() });
    return until(title, () => tab.label === title && tab);
  };

  // 並び。Firefox が行を足したり、名前を変えたりしたら、ここで気づく
  await open();
  const want = [
    "appMenu-new-tab-button2", "appMenu-new-window-button2", "appMenu-new-private-window-button2", "---",
    "nora-menu-reopen-tab", "appMenu-history-button", "appMenu-bookmarks-button", "appMenu-downloads-button", "appMenu-passwords-button", "appMenu-extensions-themes-button", "---",
    "appMenu-print-button2", "appMenu-save-file-button2", "appMenu-translate-button", "appMenu-find-button2", "appMenu-zoom-controls", "---",
    "appMenu-settings-button", "appMenu-more-button2", "appMenu-help-button2", "---",
    "appMenu-quit-button2",
  ];
  check("はじめの並び。上に、ログインの行も、余った線も無い", rows().join() === want.join(), rows());

  // 閉じたタブを開き直す
  check("まだ何も閉じていなければ、押せない", reopen().disabled && !reopen().getAttribute("shortcut"), reopen().outerHTML);
  check("名前がある。下線の字は付かない", /\S/.test(reopen().getAttribute("label")) && !/\(\w\)$/.test(reopen().getAttribute("label")), reopen().getAttribute("label"));
  await close();
  const tab = await page("ゆず茶");
  await page("京都");
  await sleep(500); // SessionStore が覚えるまで
  gBrowser.removeTab(tab);
  await until("閉じたタブを覚える", () => SessionStore.getClosedTabCountForWindow(window) === 1);
  await open();
  check("閉じたら、押せる。キーも添う", !reopen().disabled && reopen().getAttribute("shortcut").endsWith("T"), reopen().outerHTML);
  reopen().doCommand();
  await until("さっきのタブが戻る", () => gBrowser.tabs.some((t) => t.label === "ゆず茶"));
  steps.push("押すと、さっきのタブが戻る");

  // タブグループは、あるときだけ
  const groups = () => seen(document.getElementById("appMenu-tab-groups-button"));
  const group = gBrowser.addTabGroup([await page("旅")], { label: "旅" });
  await open();
  check("グループがあれば、タブグループの行が出る", groups(), rows());
  await close();
  group.ungroupTabs();
  await until("グループが無くなる", () => !gBrowser.getAllTabGroups().length);
  await open();
  check("無くなれば、行も無い", !SessionStore.savedGroups.length && !groups(), rows());

  // アカウントを使っている人(入っている、入り直しが要る、出た)には、そのまま出す
  const root = document.documentElement;
  const account = () => seen(document.getElementById("appMenu-fxa-status2"));
  const was = root.getAttribute("fxastatus");
  for (const status of ["signed_in", "login_failed", "not_verified"]) {
    root.setAttribute("fxastatus", status);
    check(`${status} の人には、アカウントの行が出る`, account(), rows());
  }
  root.setAttribute("fxastatus", "not_configured");
  check("入ったことの無い人には、出ない", !account(), rows());
  root.setAttribute("fxasignedout", "true");
  check("出た人には、出る", account(), rows());
  root.removeAttribute("fxasignedout");
  root.setAttribute("fxastatus", was);

  // ヘルプ
  document.getElementById("appMenu-help-button2").doCommand();
  await until("ヘルプの一枚", () => seen(document.getElementById("appMenu_aboutName")));
  check("端末の引っ越しの勧めは出ない。ほかの行はある", !seen(document.getElementById("appMenu-nova-switch-device-promo")) && !seen(document.getElementById("appMenu_helpSwitchDevice")) && seen(document.getElementById("appMenu_helpSafeMode")), null);
  await close();
  return JSON.stringify({ steps });
})();
