// 機能が一つ居ない窓、机が途中で転んだ窓、机を切った窓。どれでも、しまったタブに手が届く(docs/decisions/0021)
return (async () => {
  const { prefs } = Services;
  const ENABLED = "noraneko.features.enabled";
  const DESK = "noraneko.desk.enabled";
  const sys = Services.scriptSecurityManager.getSystemPrincipal();
  const { BrowserWindowTracker } = ChromeUtils.importESModule("resource:///modules/BrowserWindowTracker.sys.mjs");
  const steps = [];
  const until = async (name, f) => {
    for (let i = 0; i < 80; i++) {
      if (f()) return;
      await new Promise((r) => setTimeout(r, 50));
    }
    throw new Error(`${name}: 4 秒待っても来なかった`);
  };

  // しまったタブが二枚ある窓の覚書。手で書かずに、本物の窓から取る
  const gb = window.gBrowser;
  const tabs = ["宿", "種"].map((name) => gb.addTab(`data:text/html;charset=utf-8,<title>${name}</title>`, { triggeringPrincipal: sys }));
  await until("二枚が開く", () => tabs.every((t) => t.label.length === 1 && !t.hasAttribute("busy")));
  for (const tab of tabs) gb.hideTab(tab, "noraneko-desk");
  await ChromeUtils.importESModule("moz-src:///browser/components/sessionstore/TabStateFlusher.sys.mjs").TabStateFlusher.flushWindow(window);
  const memo = SessionStore.getWindowState(window);
  if (memo.windows[0].tabs.filter((t) => t.hidden && t.entries.length).length !== 2) throw new Error("覚書に、しまった二枚が載っていない");

  /** 窓を一枚開いて、覚書を戻す。起きるところを邪魔したいときは spoil(開く前に始める)で */
  const restored = async (name, spoil) => {
    const meet = (win) => win.addEventListener("DOMContentLoaded", () => spoil?.(win), { once: true, capture: true });
    Services.obs.addObserver(meet, "domwindowopened");
    const win = await BrowserWindowTracker.promiseOpenWindow({ openerWindow: window });
    Services.obs.removeObserver(meet, "domwindowopened");
    await win.delayedStartupPromise;
    SessionStore.setWindowState(win, JSON.stringify(memo), true); // 渡した object は書き換えられる
    await until(`${name}: 戻ってくる`, () => win.gBrowser.tabs.length === 3);
    return win;
  };
  const hidden = (win) => win.gBrowser.tabs.filter((t) => t.hidden).length;
  const button = (win) => !!win.document.getElementById("nora-desk-button")?.getBoundingClientRect().width;

  // 一つずつ抜く。机が居るなら「続き」に、居ないなら帯に
  const all = JSON.parse(prefs.getStringPref("noraneko.features.all"));
  const names = [...all.common, ...all.static];
  if (!names.includes("desk")) throw new Error("机が一覧に無い。何も見張れていない");
  for (const away of [null, ...names]) {
    const but = (list) => list.filter((n) => n !== away);
    prefs.setStringPref(ENABLED, JSON.stringify({ common: but(all.common), static: but(all.static) }));
    const win = await restored(away ?? "全員");
    const desk = away !== "desk" && away !== "tabbrowser"; // 机は tabbrowser の鏡を読む
    if (desk) await until(`${away ?? "全員"}: 続きに二枚`, () => button(win) && hidden(win) === 2);
    else await until(`${away} が居ない: 帯に出る`, () => !button(win) && hidden(win) === 0);
    steps.push(`${away ?? "全員居る"}${away ? "が居ない" : ""}: ${desk ? "続きにある" : "帯にある"}`);
    win.close();
  }
  prefs.clearUserPref(ENABLED);

  // 机が、組み立ての途中で転ぶ
  const broken = await restored("転ぶ", (win) => {
    const make = win.document.createXULElement;
    win.document.createXULElement = function (...args) {
      const node = make.apply(this, args);
      const set = (id) => {
        if (id === "nora-desk-panel") throw new Error("わざと");
        node.setAttribute("id", id);
      };
      Object.defineProperty(node, "id", { set, get: () => node.getAttribute("id") ?? "" });
      return node;
    };
  });
  await until("机が転んでも、帯に出る", () => !button(broken) && hidden(broken) === 0);
  steps.push("机が転ぶ: 帯にある");
  broken.close();

  // 机を切ってある
  prefs.setBoolPref(DESK, false);
  const off = await restored("切ってある");
  await until("机を切ってあれば、帯に出る", () => !button(off) && hidden(off) === 0);
  steps.push("机を切ってある: 帯にある");
  off.close();
  prefs.clearUserPref(DESK);
  return JSON.stringify({ steps });
})();
