// 机と続き(docs/decisions/0014)。何があってもタブが無くならないことを、いちばん見る。
return (async () => {
  const gb = window.gBrowser;
  const sys = Services.scriptSecurityManager.getSystemPrincipal();
  const steps = [];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const check = (name, got, want) => {
    if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${name}: ${JSON.stringify(got)}(ほしいのは ${JSON.stringify(want)})`);
    steps.push(name);
  };
  const until = async (name, f) => {
    for (let i = 0; i < 80; i++) {
      const v = f();
      if (v) return v;
      await sleep(100);
    }
    throw new Error(`${name}: 8 秒待っても来なかった`);
  };
  const page = (title) => `data:text/html;charset=utf-8,<title>${title}</title>`;
  const open = async (title, openerTab) => {
    const tab = gb.addTab(page(title), { triggeringPrincipal: sys, ...(openerTab && { openerBrowser: openerTab.linkedBrowser }) });
    await until(title, () => tab.label === title && !tab.hasAttribute("busy"));
    return tab;
  };
  const seen = () => gb.visibleTabs.map((t) => t.label);
  const button = document.getElementById("nora-desk-button");
  const panel = document.getElementById("nora-desk-panel");
  const later = async () => {
    const shown = new Promise((r) => panel.addEventListener("popupshown", r, { once: true }));
    button.doCommand();
    await shown;
    return [...panel.querySelectorAll(".nora-desk-name")].map((n) => n.textContent);
  };
  const press = async (selector, name) => {
    const el = [...panel.querySelectorAll(selector)].find((n) => !name || n.textContent.includes(name));
    el.click();
    await sleep(200);
  };

  const home = gb.selectedTab;
  check("用事が一つなら、何も出ない", button.hidden, true);
  const trip = await open("旅");
  const hotel = await open("宿", trip);
  const recipe = await open("ゆず茶");
  gb.selectedTab = hotel;
  gb.removeTab(home);
  await sleep(200);
  check("使っている最中は動かない", seen(), ["旅", "宿", "ゆず茶"]);

  await later();
  await press(".nora-desk-tidy");
  check("いまの用事だけ残る(開いた元も一緒に)", seen(), ["旅", "宿"]);
  check("閉じてはいない", recipe.isConnected && !recipe.closing, true);
  check("ボタンの字が見える", button.getBoundingClientRect().width > 40, true);
  check("しまったタブの数が出る", button.getAttribute("label").match(/\d+/)?.[0], "1");
  check("続きに名前で出る", await later(), ["ゆず茶"]);
  await press(".nora-desk-open", "ゆず茶");
  check("戻すと机に加わり、そのタブになる", [seen(), gb.selectedTab === recipe], [["旅", "宿", "ゆず茶"], true]);

  // 用事ごと戻る。アドレスバーから飛んだときと同じに、選ぶだけで
  await later();
  await press(".nora-desk-tidy");
  check("二枚の用事がまとめてしまわれる", seen(), ["ゆず茶"]);
  gb.selectedTab = trip;
  await sleep(200);
  check("しまったタブを選ぶと、用事ごと戻る", seen(), ["旅", "宿", "ゆず茶"]);

  // 閉じたタブを一枚だけ戻したとき、「続き」に居る仲間は連れてこない
  const map = await open("地図", trip);
  const { TabStateFlusher } = ChromeUtils.importESModule("moz-src:///browser/components/sessionstore/TabStateFlusher.sys.mjs");
  await TabStateFlusher.flush(map.linkedBrowser);
  gb.removeTab(map);
  gb.selectedTab = recipe;
  await later();
  await press(".nora-desk-tidy");
  const alone = SessionStore.undoCloseTab(window, 0, window);
  await until("一枚だけ戻る", () => alone.label === "地図" && !alone.hasAttribute("busy"));
  gb.selectedTab = recipe;
  gb.selectedTab = alone;
  await sleep(200);
  check("しまった仲間は、しまったまま", seen().sort(), ["地図", "ゆず茶"].sort());
  gb.removeTab(alone);
  gb.selectedTab = trip;
  await sleep(200);

  // 机の最後の一枚を閉じても、続きがあれば窓は残る
  gb.selectedTab = recipe;
  await later();
  await press(".nora-desk-tidy");
  document.getElementById("cmd_close").doCommand();
  await until("新しいタブが一枚", () => !recipe.isConnected && gb.visibleTabs.length === 1);
  check("窓は残り、続きも残る", [window.closed, trip.isConnected, hotel.isConnected], [false, true, true]);

  // Ctrl+T は新しい用事
  gb.selectedTab = trip;
  await sleep(200);
  document.getElementById("cmd_newNavigatorTab").doCommand();
  const blank = await until("新しいタブ", () => gb.selectedTab !== trip && gb.selectedTab);
  const errand = (tab) => JSON.parse(SessionStore.getCustomTabValue(tab, "noraneko-errand")).id;
  check("新しいタブは新しい用事", errand(blank) !== errand(trip), true);
  check("開いたタブは元と同じ用事", errand(hotel), errand(trip));

  // Firefox のグループ
  const c = await open("本"), d = await open("棚");
  const group = gb.addTabGroup([c, d], { label: "読書", color: "blue" });
  await sleep(200);
  await later();
  await press(".nora-desk-tidy");
  const tag = () => group.querySelector(".tab-group-label").checkVisibility();
  check("グループの札も一緒にしまわれる", [c.hidden, d.hidden, tag()], [true, true, false]);
  check("グループの名前で出る", (await later()).includes("読書"), true);
  await press(".nora-desk-open", "読書");
  check("グループのまま、札も戻る", [c.hidden, d.group === group, tag()], [false, true, true]);

  // 次の日。覚書の日付を昨日にして、窓の復元を知らせる
  SessionStore.setCustomWindowValue(window, "noraneko-desk-day", "2000-1-1");
  window.dispatchEvent(new Event("SSWindowRestored"));
  await sleep(200);
  check("次の日は、見ていた用事だけ", seen().sort(), ["本", "棚"].sort());
  window.dispatchEvent(new Event("SSWindowRestored"));

  // 見えている最後の一枚を、別の窓へ出す。続きのある窓は残る
  const last = await open("最後");
  gb.selectedTab = last;
  await later();
  await press(".nora-desk-tidy");
  check("最後の一枚だけが見えている", seen(), ["最後"]);
  const rests = gb.tabs.filter((t) => t.hidden).length;
  const other = gb.replaceTabWithWindow(last);
  await until("別の窓", () => other.gBrowser?.selectedTab?.label === "最後");
  await sleep(500);
  check("窓は残り、続きも全部ある", [window.closed, gb.tabs.filter((t) => t.hidden).length, gb.visibleTabs.length], [false, rests, 1]);
  other.close();

  // 二枚目の窓でも同じに
  const w = await ChromeUtils.importESModule("resource:///modules/BrowserWindowTracker.sys.mjs").BrowserWindowTracker.promiseOpenWindow({ openerWindow: window });
  await w.delayedStartupPromise;
  const label = () => w.document.getElementById("nora-desk-button")?.getAttribute("label");
  const base = await until("二枚目のボタン", label);
  const [x, y] = ["東", "西"].map((title) => w.gBrowser.addTab(page(title), { triggeringPrincipal: sys }));
  const y2 = w.gBrowser.addTab(page("西の隣"), { triggeringPrincipal: sys, openerBrowser: y.linkedBrowser });
  await until("二枚目でも、用事の紙が敷かれる", () => y.getAttribute("nora-desk-sheet") === "first" && y2.getAttribute("nora-desk-sheet") === "last");
  w.gBrowser.selectedTab = y;
  w.document.getElementById("nora-desk-button").doCommand();
  (await until("二枚目の一枚", () => w.document.querySelector(".nora-desk-tidy"))).click();
  await until("二枚目でも、枚数が出る", () => label() !== base && label().includes("2"));
  check("二枚目でも、日を控える", [x.hidden, SessionStore.getCustomWindowValue(w, "noraneko-desk-day") !== ""], [true, true]);
  w.close();

  // 切ったら全部戻る
  const total = gb.tabs.length;
  Services.prefs.setBoolPref("noraneko.desk.enabled", false);
  check("切ると、全部戻る", [gb.visibleTabs.length, gb.tabs.filter((t) => t.hidden).length], [total, 0]);
  check("札も消える", document.getElementById("nora-desk-button"), null);
  Services.prefs.clearUserPref("noraneko.desk.enabled");
  check("入れ直せる", !!document.getElementById("nora-desk-button"), true);
  return JSON.stringify({ steps });
})();
