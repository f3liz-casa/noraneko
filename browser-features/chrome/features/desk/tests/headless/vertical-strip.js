// pref sidebar.verticalTabs true
// 縦の帯(docs/decisions/0019)。起動のときから縦
return (async () => {
  const gb = window.gBrowser;
  const sys = Services.scriptSecurityManager.getSystemPrincipal();
  const steps = [];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const check = (name, ok, seen) => {
    if (!ok) throw new Error(`${name}: ${JSON.stringify(seen)}`);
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
  const box = (el) => el.getBoundingClientRect();
  const open = async (title, openerTab, how) => {
    const tab = gb.addTab(`data:text/html;charset=utf-8,<title>${title}</title>`, { triggeringPrincipal: sys, ...how, ...(openerTab && { openerBrowser: openerTab.linkedBrowser }) });
    await until(title, () => tab.label === title && !tab.hasAttribute("busy"));
    return tab;
  };
  const strip = document.getElementById("sidebar-container");
  const button = document.getElementById("nora-desk-button");

  const home = gb.selectedTab;
  const trip = await open("旅"), hotel = await open("宿", trip), tea = await open("ゆず茶");
  gb.selectedTab = trip;
  gb.removeTab(home);
  await sleep(600);
  check("縦に並ぶ", box(hotel).top > box(trip).top && box(hotel).left === box(trip).left, [box(trip), box(hotel)]);
  check("一枚は低め", box(tea).height <= 36, box(tea).height);
  check("用事の紙が続いている", trip.getAttribute("nora-desk-sheet") === "first" && box(trip).bottom === box(hotel).top, [box(trip).bottom, box(hotel).top]);
  check("ほかの用事とは離れている", box(tea).top - box(hotel).bottom >= 4, [box(hotel).bottom, box(tea).top]);

  check("「続き」は帯のいちばん下に、幅いっぱい", button.parentElement.id === "vertical-tabs" && box(button).top > box(tea).bottom && box(button).width > 200, box(button));
  const panel = document.getElementById("nora-desk-panel");
  button.doCommand();
  await until("一枚が開く", () => panel.state === "open");
  panel.querySelector(".nora-desk-tidy").click();
  await until("しまわれる", () => tea.hidden && button.getAttribute("label").includes("1"));

  // 固定したタブは、増えても同じ場所と大きさ
  const one = await open("一", null, { pinned: true });
  await sleep(300);
  const alone = box(one);
  const two = await open("二", null, { pinned: true });
  await sleep(300);
  check("固定したタブは動かない", Math.abs(alone.width - box(one).width) < 1 && alone.left === box(one).left && box(two).top === alone.top, [alone, box(one), box(two)]);

  // ふち。つまんで動かすのも、二度押すのも、本物と同じ押しかたで
  const edge = document.getElementById("sidebar-launcher-splitter");
  check("ふちに説明がある", !!edge.getAttribute("tooltiptext"), edge.getAttribute("tooltiptext"));
  const mouse = (type, x, buttons, clickCount = 1) => window.synthesizeMouseEvent(type, x, 400, { button: 0, buttons, clickCount }, {});
  const grab = () => box(edge).left + 2;
  const drag = async (to) => {
    const from = grab();
    mouse("mousemove", from, 0);
    mouse("mousedown", from, 1);
    for (let i = 1; i <= 6; i++) (mouse("mousemove", from + ((to - from) * i) / 6, 1), await sleep(30));
    mouse("mouseup", to, 0);
    await sleep(700);
  };
  const twice = async () => {
    const x = grab();
    for (const n of [1, 2]) (mouse("mousedown", x, 1, n), mouse("mouseup", x, 0, n));
    await sleep(900);
  };
  await drag(320);
  const wide = box(strip).width;
  check("つまんで広げられる", Math.abs(wide - 320) < 12, wide);
  await twice();
  check("二度押すと細くなる", box(strip).width < 70, box(strip).width);
  check("細くても、しまったタブの数まで字が収まる", box(button.querySelector(".toolbarbutton-text")).right <= box(strip).right && box(button.querySelector(".toolbarbutton-text")).left >= 0, box(button.querySelector(".toolbarbutton-text")));
  await twice();
  check("もう一度で元の幅", Math.abs(box(strip).width - wide) < 2, box(strip).width);
  await drag(60);
  check("左へ寄せても細くなる", box(strip).width < 70, box(strip).width);
  await drag(260);
  check("細い所から、つまんで戻せる", Math.abs(box(strip).width - 260) < 12, box(strip).width);

  // 横へ、そして縦へ
  Services.prefs.setBoolPref("sidebar.verticalTabs", false);
  await sleep(800);
  check("横にすると「続き」は帯の端へ", button.previousElementSibling?.id === "alltabs-button" && box(button).width > 40, [button.previousElementSibling?.id, box(button)]);
  Services.prefs.setBoolPref("sidebar.verticalTabs", true);
  await sleep(800);
  check("縦に戻すと下へ", button.previousElementSibling === gb.tabContainer && box(button).width > 200, box(button));

  // 切ると、Firefox の縦のタブに戻る
  Services.prefs.setBoolPref("noraneko.desk.enabled", false);
  await sleep(300);
  check("切ると Firefox のまま", box(trip).height > 38 && !edge.hasAttribute("tooltiptext"), box(trip).height);
  Services.prefs.clearUserPref("noraneko.desk.enabled");
  return JSON.stringify({ steps });
})();
