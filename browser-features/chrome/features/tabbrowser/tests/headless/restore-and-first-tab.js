// 162 で起きた二つを見張る。合わない段は throw する = 試験が落ちる。
//   1. 復元したタブが、組(グループ)の中のものも、gBrowser.tabs に全部居ること
//      (allTabs の控えが古いまま残り、組のタブは並びにも入っていなかった)
//   2. 窓が最初から持っているタブも、ほかのタブと同じに動いて、閉じられること
//      (本家の listener と filter が真の private になり、引き取れていなかった)
return (async () => {
  const gb = window.gBrowser;
  const sys = Services.scriptSecurityManager.getSystemPrincipal();
  const steps = [];
  const check = (name, got, want) => {
    if (JSON.stringify(got) !== JSON.stringify(want)) {
      throw new Error(`${name}: ${JSON.stringify(got)}(ほしいのは ${JSON.stringify(want)})`);
    }
    steps.push(name);
  };
  const until = async (name, f) => {
    for (let i = 0; i < 100; i++) {
      if (f()) return;
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error(`${name}: 10 秒待っても来なかった`);
  };
  const inStrip = () => document.querySelectorAll("#tabbrowser-tabs tab").length;

  const first = gb.tabs[0];

  // 最初のタブの listener は一つだけで、うちのもの
  if (gb._tabListeners) check("最初のタブの listener を引き取っている", gb._tabListeners.get(first)?.mTabBrowser === gb, true);
  const seen = [];
  const listener = { onLocationChange: (browser, progress, _req, uri) => progress.isTopLevel && browser === first.linkedBrowser && seen.push(uri.spec) };
  gb.addTabsProgressListener(listener);
  const load = async (url) => {
    first.linkedBrowser.fixupAndLoadURIString(url, { triggeringPrincipal: sys });
    await until(url, () => first.linkedBrowser.currentURI.spec === url && !first.hasAttribute("busy") && first.label === first.linkedBrowser.contentTitle);
  };
  await load("data:text/html,<title>one</title>");
  await load("about:support"); // 親の process へ移る
  await load("data:text/html,<title>two</title>"); // 戻る
  check("process が替わっても、知らせは一度ずつ", seen.length, 3);
  gb.removeTabsProgressListener(listener);

  // どのタブも、process が替わったことを知らせる(本家の窓の仕組みは、最初のタブしか知らない)
  const second = gb.addTab("data:text/html,<title>s</title>", { triggeringPrincipal: sys });
  await until("二つ目のタブを読む", () => second.label === "s");
  const told = [];
  for (const type of ["BeforeTabRemotenessChange", "TabRemotenessChange"]) {
    gb.tabContainer.addEventListener(type, (e) => e.target === second && told.push(type));
  }
  second.linkedBrowser.fixupAndLoadURIString("about:support", { triggeringPrincipal: sys });
  await until("二つ目のタブが親の process へ", () => told.length >= 2 && second.linkedBrowser.currentURI.spec === "about:support");
  check("process が替わる前とあとに一度ずつ", told, ["BeforeTabRemotenessChange", "TabRemotenessChange"]);

  // ページが自分を閉じる(window.close())。ログインの小さな窓がタブで開いたときの閉じかた
  Services.prefs.setBoolPref("dom.allow_scripts_to_close_windows", true);
  const selfClosing = gb.addTab("data:text/html,<title>bye</title><script>setTimeout(() => close(), 200)</script>", { triggeringPrincipal: sys });
  await until("自分で閉じるタブ", () => !selfClosing.isConnected);
  Services.prefs.clearUserPref("dom.allow_scripts_to_close_windows");
  steps.push("window.close() で閉じる");

  // 復元: 遅延のタブ・グループ・固定を一度に。残したまま足す(overwrite = false)
  const principal = window.E10SUtils.SERIALIZED_SYSTEMPRINCIPAL;
  const entry = (title) => ({ entries: [{ url: `data:text/html,<title>${title}</title>`, title, triggeringPrincipal_base64: principal }] });
  const before = gb.tabs.length;
  SessionStore.setWindowState(window, JSON.stringify({
    windows: [{
      selected: 1,
      groups: [{ id: "g1", name: "組", color: "blue", collapsed: false }],
      tabs: [entry("r1"), entry("r2"), { ...entry("r3"), groupId: "g1" }, { ...entry("r4"), groupId: "g1" }],
    }],
  }), false);
  await until("復元したタブが並ぶ", () => inStrip() > before);
  check("復元の直後に、並びと一覧が同じ数", [gb.tabs.length, inStrip()], [before + 4, before + 4]);
  check("場所の番号も続いている", gb.tabs.map((t) => t._tPos ?? t._index), gb.tabs.map((_, i) => i));
  check("組の中身も居る", gb.tabs.filter((t) => t.group?.id === "g1").length, 2);

  // 選ばれるタブが、いまのタブと違うコンテナーのとき。使い回せないので、新しいタブに替えて、前のものは閉じる
  gb.selectedTab = second;
  const opened = [];
  gb.tabContainer.addEventListener("TabOpen", (e) => opened.push(e.target));
  const had = gb.tabs.length;
  SessionStore.setWindowState(window, JSON.stringify({ windows: [{ selected: 1, tabs: [{ ...entry("c1"), userContextId: 1 }] }] }), false);
  await until("別のコンテナーのタブが並ぶ", () => gb.tabs.some((t) => t.userContextId === 1));
  check("一覧と並びが同じ数のまま", gb.tabs.length === inStrip() && gb.tabs.length >= had, true);
  check("開いたと知らせる", opened.some((t) => t.userContextId === 1), true);

  // 最初のタブを閉じる
  gb.selectedTab = gb.tabs.at(-1);
  const count = gb.tabs.length;
  gb.removeTab(first);
  await until("最初のタブが閉じる", () => !first.isConnected);
  check("残りはそのまま", [gb.tabs.length, inStrip()], [count - 1, count - 1]);

  return JSON.stringify({ steps: steps.length, last: steps.at(-1) });
})();
