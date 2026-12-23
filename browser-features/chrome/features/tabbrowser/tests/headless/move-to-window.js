// タブが窓をまたいで移ることを見張る。合わない段は throw する = 試験が落ちる。
//   - 元の窓から居なくなり、新しい窓には移したタブだけが居ること
//     (162 では途中で throw して、元のタブが残り、新しい窓に空のタブが開いていた)
//   - 読み直さず、同じ中身のまま移ること(browserId が同じ)
//   - コンテナー・グループ・消音・遅延が保たれること
//   - 別の窓へ渡して戻せること、最後の一枚では何もしないこと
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
    for (let i = 0; i < 150; i++) {
      if (f()) return;
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error(`${name}: 15 秒待っても来なかった`);
  };
  const page = (title) => `data:text/html,<title>${title}</title>`;
  const open = async (title, options = {}) => {
    const tab = gb.addTab(page(title), { triggeringPrincipal: sys, ...options });
    await until(`${title} を読む`, () => tab.label === title && !tab.hasAttribute("busy"));
    return tab;
  };
  const opened = [];
  // 新しい窓が開いて、want 枚を受け取り終わるまで待つ
  const moved = async (name, win, want) => {
    if (!win) throw new Error(`${name}: 窓が開かなかった`);
    opened.push(win);
    await until(name, () =>
      win.gBrowserInit?.delayedStartupFinished && !win.gBrowserInit.isAdoptingTab() && win.gBrowser.tabs.length === want);
    return win;
  };
  const ids = (win) => win.gBrowser.tabs.map((t) => t.linkedBrowser.browserId);
  const inStrip = () => document.querySelectorAll("#tabbrowser-tabs tab").length;

  // --- 一枚
  const a = await open("a");
  const aId = a.linkedBrowser.browserId;
  let before = gb.tabs.length;
  let win = await moved("a が移る", gb.replaceTabWithWindow(a), 1);
  await until("元の窓から居なくなる", () => gb.tabs.length === before - 1);
  check("元の窓の並びからも消える", [inStrip(), a.isConnected], [before - 1, false]);
  check("同じ中身のまま、読み直さずに移る", [ids(win), win.gBrowser.selectedTab.label], [[aId], "a"]);
  // 移った先でも、ふつうのタブとして動く
  const there = win.gBrowser.selectedTab;
  there.linkedBrowser.fixupAndLoadURIString(page("a2"), { triggeringPrincipal: sys });
  await until("移った先で別のページを読む", () => there.label === "a2");

  // --- コンテナー(見ているタブ)
  const c = await open("c", { userContextId: 2 });
  const cId = c.linkedBrowser.browserId;
  gb.selectedTab = c;
  win = await moved("コンテナーのタブが移る", gb.replaceTabsWithWindow(c), 1);
  let tab = win.gBrowser.selectedTab;
  check(
    "コンテナーが保たれる",
    [ids(win), tab.userContextId, tab.linkedBrowser.getAttribute("usercontextid"), tab.linkedBrowser.contentPrincipal.originAttributes.userContextId],
    [[cId], 2, "2", 2],
  );
  check("アドレスバーの印も出る", win.document.getElementById("userContext-icons").hidden, false);

  // --- 窓から窓へ(タブを別の窓の帯に落としたとき)。本家の drop は先に数えてから渡す
  gb.recordTabMetrics(
    gb.TabMetrics.METRIC_ACTION?.ADOPT,
    gb.TabMetrics.userTriggeredContext(gb.TabMetrics.METRIC_SOURCE.DRAG_AND_DROP),
    { tabCount: 1 },
  );
  tab = gb.adoptTab(tab, { tabIndex: 1, selectTab: true });
  check("戻しても同じ中身・同じコンテナー", [tab.linkedBrowser.browserId, tab.userContextId, tab.selected], [cId, 2, true]);
  await until("空になった窓は閉じる", () => win.closed);

  // --- いくつか選んで。並びと、それぞれのコンテナーが保たれる
  const d = await open("d", { userContextId: 1 });
  const e = await open("e");
  const f = await open("f", { userContextId: 2 });
  gb.selectedTab = e;
  for (const t of [d, e, f]) gb.addToMultiSelectedTabs(t);
  check("選んだもの", gb.selectedElements.map((t) => t.label), ["d", "e", "f"]);
  before = gb.tabs.length;
  win = await moved("三枚が移る", gb.replaceTabsWithWindow(e), 3);
  await until("三枚とも元の窓から居なくなる", () => gb.tabs.length === before - 3);
  check(
    "並びとコンテナーが保たれる",
    win.gBrowser.tabs.map((t) => [t.label, t.userContextId, t.selected]),
    [["d", 1, false], ["e", 0, true], ["f", 2, false]],
  );

  // --- グループごと
  const g = await open("g", { userContextId: 1 });
  const h = await open("h");
  const group = gb.addTabGroup([g, h], { label: "G", color: "blue" });
  const groupId = group.id;
  win = await moved("グループが移る", gb.replaceGroupWithWindow(group), 2);
  check(
    "グループの名前と色が保たれる",
    [win.gBrowser.tabGroups.map((x) => [x.id, x.label, x.color]), win.gBrowser.tabs.map((t) => [t.label, t.userContextId, t.group?.label])],
    [[[groupId, "G", "blue"]], [["g", 1, "G"], ["h", 0, "G"]]],
  );
  check("元の窓にグループは残らない", gb.tabGroups.length, 0);

  // --- 消音したタブ・鳴っているタブ。162 で <browser>.mute() は無くなった
  const m = await open("m");
  m.toggleMuteAudio();
  win = await moved("消音したタブが移る", gb.replaceTabWithWindow(m), 1);
  check("消音のまま", win.gBrowser.selectedTab.muted, true);
  const loud = await open("loud");
  loud.toggleAttribute("soundplaying", true);
  gb.removeTab(loud);
  check("鳴っているタブを閉じられる", loud.isConnected, false);

  // --- まだ読んでいないタブ
  const lazy = gb.addTab(page("lazy"), { triggeringPrincipal: sys, createLazyBrowser: true, userContextId: 1 });
  win = await moved("読んでいないタブが移る", gb.replaceTabWithWindow(lazy), 1);
  check("コンテナーが保たれる(読んでいないタブ)", win.gBrowser.selectedTab.userContextId, 1);
  await until("移った先で読まれる", () => win.gBrowser.selectedBrowser.currentURI.spec === page("lazy"));

  // --- 「すべてのタブ」の一覧は、選んだタブを setSelectedTab で渡す
  const last = await open("last");
  gb.setSelectedTab(last);
  check("setSelectedTab で選べる", gb.selectedTab === last, true);

  // --- 最後の一枚では何もしない
  for (const t of gb.tabs) if (t !== last) gb.removeTab(t);
  check("最後の一枚は移さない", [gb.replaceTabWithWindow(last), gb.replaceTabsWithWindow(last), gb.tabs.length], [null, null, 1]);

  for (const w of opened) if (!w.closed) w.close();
  return JSON.stringify({ steps: steps.length, last: steps.at(-1) });
})();
