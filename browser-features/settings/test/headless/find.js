// 機能をさがす: 言葉で見つけて、その行まで行く。メニューのものは、その場でする(docs/decisions/0020)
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
  const ja = Services.locale.appLocaleAsBCP47.startsWith("ja");
  const tab = gBrowser.addTab("about:nora:settings#first", { triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal() });
  gBrowser.selectedTab = tab;
  const doc = () => tab.linkedBrowser.contentDocument;
  await until("設定の頁", () => doc()?.querySelector(".nu-rail-d2 .nu-rail-item"));
  const win = doc().defaultView;
  const box = doc().querySelector(".nf-find input");
  const type = (q) => {
    box.focus();
    box.value = q;
    box.dispatchEvent(new win.InputEvent("input", { bubbles: true }));
  };
  const rows = () => [...doc().querySelectorAll(".nf-hit")].map((r) => r.dataset.id);
  const find = async (q) => {
    type("");
    await until("前の答えが消える", () => !doc().querySelector(".nf-hit"));
    type(q);
    await until(`「${q}」に合うもの`, () => rows().length);
    return rows();
  };
  const row = (id) => doc().querySelector(`.nf-hit[data-id="${id}"]`);

  check("書くまでは、何も出さない", !doc().querySelector(".nf-hits") && !doc().querySelector("mark"), null);

  // 1. 言葉で見つかる。読みでも、困りごとの言葉でも
  const asks = ja
    ? [["もじ", "zoom"], ["文字を大きくしたい", "zoom"], ["ダークモード", "appearance"], ["りれき", "history"], ["ほぞんさき", "downloads"], ["ウインドウ", "windowDensity"], ["トラッキング防止", "etpStatus"], ["コントラスト", "contrast"], ["ぷろきしー", "networkProxy"], ["たてたぶ", "browserLayout"], ["コンテナー", "containers"], ["ほんやく", "translations"], ["AI", "door-ai"], ["チャット", "door-ai"], ["同期", "door-sync"], ["スマホ", "door-sync"], ["拡張機能", "requests"], ["ねこ", "noraneko.newtab.cat"]]
    : [["text size", "zoom"], ["dark mode", "appearance"], ["too many tabs", "noraneko.desk.enabled"], ["vertical tabs", "browserLayout"], ["AI", "door-ai"], ["chatbot", "door-ai"], ["sync", "door-sync"], ["phone", "door-sync"], ["cat", "noraneko.newtab.cat"], ["tracking protection", "etpStatus"]];
  for (const [q, want] of asks) {
    const got = await find(q);
    check(`「${q}」→ ${want}`, got.slice(0, 5).some((id) => id === want || id.startsWith(`${want}.`)), got);
  }
  check("探しているあいだ、どの章もいまの場所ではない", !doc().querySelector(".nu-rail-d1 [aria-current]"), null);
  // 印が付くのは題の字に合ったときだけ。言いかえや、もとの名前で合ったものには付かない
  await find(ja ? "ねこ" : "cat");
  check("合った所に印", row("noraneko.newtab.cat")?.querySelector("mark")?.textContent.length > 0, row("noraneko.newtab.cat")?.textContent);

  check("いま隠れているものは、出さない", !(await find(ja ? "コンテナー" : "container")).some((id) => id.startsWith("siteContainers")), rows());

  // 打っている途中(もj)では、「無かった」と言わずに待つ
  type("もj");
  await until("元の章のまま待つ", () => !doc().querySelector(".nf-hits") && doc().querySelector(".nu-rail-d1 [aria-current]"));
  steps.push("打っている途中は、元の章のまま待つ");

  // 2. 押すと、その章のその行まで行く
  const q = ja ? "下線" : "underline";
  const got = await find(q);
  check("行が見つかる", got.includes("motionAndLink.alwaysUnderlineLinks"), got);
  row("motionAndLink.alwaysUnderlineLinks").click();
  const lit = await until("行が塗られる", () => doc().querySelector("[data-found]"));
  check("その行まで連れていく", lit.id === "setting-control-alwaysUnderlineLinks" && win.location.hash === "#also", [lit.id, win.location.hash]);
  await sleep(300);
  const { top, bottom } = lit.getBoundingClientRect();
  check("画面の中にある", top >= 0 && bottom <= win.innerHeight, [top, bottom]);
  check("答えは引っこむ", !doc().querySelector(".nf-hits"), null);
  await until("印は消える", () => !doc().querySelector("[data-found]"));

  // 3. メニューのものは、場所とキーを見せて、その場でする
  await find(ja ? "栞" : "favorites");
  const bookmarks = await until("栞の一枚", () => row("menu:menu_bookmarksSidebar"));
  check("どこにあるかと、キーが書いてある", bookmarks.querySelector("kbd")?.textContent.includes("B") && bookmarks.querySelector(".nf-hit-where").textContent.split("›").length >= 3, bookmarks.textContent);
  check("初めは開いていない", !window.SidebarController.isOpen, null);
  bookmarks.click();
  await until("栞の一枚が開く", () => window.SidebarController.isOpen && window.SidebarController.currentID === "viewBookmarksSidebar");
  steps.push("栞の一枚が開く");
  window.SidebarController.hide();

  // 4. 頼んでいないお願いは、探しても出てこない
  for (const ask of ja ? ["ログイン", "同期", "宣伝"] : ["sign in", "sync", "refer"]) {
    type(ask);
    await sleep(150);
    const asked = rows().filter((id) => ["menu:sync-setup", "menu:menu_referralsPage", "menu:bookmarksRemoteTabsPromo", "menu:helpSwitchDevice"].includes(id));
    check(`「${ask}」で、お願いは出ない`, asked.length === 0, asked);
  }

  // 5. 無いとき、やめるとき
  type("ぴよぴよzzqq");
  await until("無いと言う", () => doc().querySelector('a[href="about:preferences"].nf-more') && !rows().length);
  steps.push("無いときは、無いと言う");
  box.dispatchEvent(new win.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
  await until("Esc で元の章へ", () => box.value === "" && doc().querySelector(".nu-rail-d1 [aria-current]"));
  steps.push("Esc で元の章へ");

  // 6. 言いかえの行き先が、本当にある(Firefox の版が上がって名前が変わったら、ここで分かる)
  const missing = ["menu_openAddons", "historyRestoreLastSession", "menu_historySidebar", "menu_bookmarksSidebar", "bookmarksShowAll", "menu_bookmarkThisPage", "menu_openHelp", "fullScreenItem", "menu_taskManager", "helpSafeMode", "menu_print", "menu_newPrivateWindow", "sanitizeItem", "menu_customizeToolbars", "menu_sendLink"].filter((id) => !document.getElementById(id));
  check("言いかえを書いたメニューが、全部ある", missing.length === 0, missing);
  return JSON.stringify({ steps });
})();
