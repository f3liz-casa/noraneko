// 設定は、ロビーから。いつ触るかで四つの章(docs/decisions/0022、0023)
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
  let tab;
  const doc = () => tab.linkedBrowser.contentDocument;
  const at = () => [...(doc()?.querySelectorAll(".nu-rail-d1 > .nu-rail-item") ?? [])].findIndex((r) => r.hasAttribute("aria-current"));
  const lobby = () => doc()?.querySelector(".nf-doors")?.getBoundingClientRect().height > 0;
  const open = async (hash) => {
    if (tab) gBrowser.removeTab(tab);
    tab = gBrowser.addTab(`about:nora:settings${hash}`, { triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal() });
    gBrowser.selectedTab = tab;
    await until("設定の頁", () => doc()?.querySelector("setting-group, #drift .nu-mark") && at() >= 0);
    await sleep(500);
  };
  const go = async (hash) => {
    doc().defaultView.location.hash = hash;
    await sleep(700);
  };
  const cards = () => [...doc().querySelectorAll(".nu-group[id]")].filter((c) => c.getBoundingClientRect().height);

  // ロビー: 扉が四つ。設定そのものは無く、絵は全部ある
  tab = gBrowser.addTab("about:nora:settings", { triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal() });
  gBrowser.selectedTab = tab;
  await until("ロビー", lobby);
  await sleep(500);
  const doors = [...doc().querySelectorAll(".nf-door")];
  check("扉が四つ。設定の行も、左の一覧も無い", doors.length === 4 && !doc().querySelector("setting-group, .nu-row, .nu-rail"), doors.length);
  const lobbyIcons = [...doc().querySelectorAll(".nf-door img")];
  check("名前と絵が、四つずつ出ている", lobbyIcons.length === 16 && doors.every((d) => [...d.querySelectorAll("li")].every((l) => l.textContent && !/settings\.|^[a-z]+[A-Z]/.test(l.textContent))) && lobbyIcons.every((i) => i.complete && i.naturalWidth > 0), lobbyIcons.filter((i) => !i.naturalWidth).map((i) => i.src));
  check("巻かずに、全部見える", doc().documentElement.scrollHeight <= 860, doc().documentElement.scrollHeight);
  doors[1].querySelector("h2 a").click();
  await until("扉を押すと、その章へ", () => at() === 1 && !lobby());
  doc().querySelector(".nu-rail > .nu-rail-item").click();
  await until("「設定」を押すと、ロビーへ戻る", lobby);
  doc().querySelector('.nf-door:nth-child(4) a[href="#dataCollection"]').click();
  await until("名前を押すと、その一枚へ", () => at() === 3 && doc().querySelector("#g-dataCollection[data-found]"));
  steps.push("ロビーから、章へも一枚へも行けて、戻れる");
  // 書いて探す。欄は消えない。選ぶと、そこへ
  doc().querySelector(".nu-rail > .nu-rail-item").click();
  const box = await until("さがす欄", () => lobby() && doc().querySelector(".nf-find input"));
  box.focus();
  box.value = "DNS over HTTPS"; // 替えた題の、もとの名前
  box.dispatchEvent(new (doc().defaultView.InputEvent)("input", { bubbles: true }));
  const hit = await until("もとの名前でも見つかる", () => doc().querySelector('.nf-hit[data-id="dnsOverHttps"]'));
  check("書いているあいだ、欄は同じもの", doc().querySelector(".nf-find input") === box && doc().activeElement === box && !lobby(), null);
  hit.click();
  await until("選んだら、その一枚へ", () => at() === 3 && doc().querySelector('#g-dnsOverHttps[data-found]'));

  // 一覧と右が、いつも同じ数。押しても着かない行は無い
  const all = [];
  for (const [i, id] of ["first", "often", "also", "deep"].entries()) {
    await go(id);
    const rail = [...doc().querySelectorAll(".nu-rail-d2 .nu-rail-item")].map((r) => r.textContent);
    check(`${id}: 一覧と中身がそろう`, at() === i && rail.length === cards().length && rail.length >= 8, [at(), rail, cards().map((c) => c.id)]);
    check(`${id}: 名前がある`, rail.every((name) => name && !/^[a-z]+[A-Z]|settings\./.test(name)), rail);
    const icons = [...doc().querySelectorAll(".nu-rail-d2 img")];
    check(`${id}: 話題ごとに絵が一つ`, icons.length >= 5 && new Set(icons.map((i) => i.src)).size === icons.length && icons.every((i) => i.naturalWidth > 0), icons.map((i) => i.src));
    all.push(...cards().map((c) => c.id), ...[...doc().querySelectorAll("setting-control")].filter((c) => c.getBoundingClientRect().height).map((c) => c.id));
  }
  check("同じものが、二か所に無い", new Set(all).size === all.length, all.filter((x, i) => all.indexOf(x) !== i));

  // じかに開いても同じ。見えるかどうかが、あとから決まる一枚がある(サイト専用のコンテナー)
  for (const id of ["often", "also"]) {
    await open(`#${id}`);
    const rail = doc().querySelectorAll(".nu-rail-d2 .nu-rail-item").length;
    check(`${id}: じかに開いても、一覧と中身がそろう`, rail === cards().length && rail >= 8, [rail, cards().map((c) => c.id)]);
  }

  // 題を替えた一枚。題はこちらの言葉、「詳細情報」は Firefox のまま、もとの名前は説明に
  await open("#etpStatus");
  const etp = doc().querySelector("#g-etpStatus moz-fieldset");
  const plain = [etp.label, etp.description, etp.supportPage, etp.iconSrc];
  check("むずかしい題は替わっている", !/トラッキング|Tracking/.test(etp.label) && /トラッキング|Tracking/.test(etp.description) && etp.supportPage && etp.iconSrc.includes("tracking-protection"), plain);

  // 絵で選ぶ札は、一つの問いの中で同じ大きさ
  await open("#first");
  const pickers = [...doc().querySelectorAll("moz-visual-picker")].map((p) => [...p.querySelectorAll("moz-visual-picker-item")].map((i) => { const b = i.getBoundingClientRect(); return `${Math.round(b.width)}x${Math.round(b.height)}`; }));
  check("絵の札の大きさがそろう", pickers.length >= 2 && pickers.every((p) => p.length >= 2 && new Set(p).size === 1), pickers);
  const drawn = [...doc().querySelectorAll('[data-ff-group="browserLayout"] moz-visual-picker-item')].map((i) => i.shadowRoot.querySelector("img"));
  check("絵の上の端がそろう", Math.abs(drawn[0].getBoundingClientRect().top - drawn[1].getBoundingClientRect().top) <= 2, drawn.map((i) => i.getBoundingClientRect().top));
  check("タブの絵が出ている", drawn.length === 2 && drawn.every((i) => i.src.includes("noraneko-settings") && i.complete && i.naturalWidth > 0), drawn.map((i) => i?.src));

  // Firefox の版が上がって、置き場の無いもの・見つからないものが出たら、ここで分かる
  Services.prefs.setBoolPref("noraneko.pages.ura", true);
  await open("#dev");
  const drift = await until("差", () => [...doc().querySelectorAll("#drift .nu-row")]);
  const lists = drift.map((r) => [...r.querySelectorAll("li")].map((l) => l.textContent));
  check("読めなかったもの・置き場の無いもの・見つからないものは無い", lists.slice(2, 5).every((l) => !l.length), lists.slice(2));
  Services.prefs.clearUserPref("noraneko.pages.ura");

  // 一枚の名前でも、前の節の名前でも行ける
  await open("#newtab");
  const lit = await until("一枚が塗られる", () => doc().querySelector("[data-found]"));
  check("新しいタブの歯車から来たら、その一枚へ", lit.id === "g-newtab" && at() === 2, [lit.id, at()]);
  // 翻訳の行は、noraneko の言葉で一つだけ
  await open("#often");
  check("翻訳の行は一つ", doc().getElementById("browser.translations.automaticallyPopup") && !doc().getElementById("setting-control-offerTranslations"), null);
  // 利用データを送らない Firefox では、送る・送らないの行を出さない。中にあった行は残る
  await open("#dataCollection");
  await until("おすすめの行", () => doc().getElementById("setting-control-addonRecommendationEnabled"));
  const { AppConstants } = ChromeUtils.importESModule("resource://gre/modules/AppConstants.sys.mjs");
  const unsent = ["submitHealthReportBox", "submitUsagePingBox", "telemetryContainer"].filter((id) => doc().getElementById(`setting-control-${id}`)).length;
  // 三つそろって見つかることは、Firefox で名前が変わっていないことも確かめる
  check("送るときだけ、送る行がある", unsent === (AppConstants.MOZILLA_OFFICIAL ? 3 : 0), [unsent, AppConstants.MOZILLA_OFFICIAL]);
  await go("look");
  check("前の節の名前でも着く", at() === 0, at());
  await go("");
  check("# が空なら、ロビー", lobby(), doc().location.href);
  gBrowser.removeTab(tab);
  return JSON.stringify({ steps });
})();
