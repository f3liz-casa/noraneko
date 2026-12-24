// 設定は、いつ触るかで四つの章(docs/decisions/0022)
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
  const open = async (hash = "") => {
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

  await open();
  check("初めて開いたら、はじめに決める", at() === 0, at());

  // 一覧と右が、いつも同じ数。押しても着かない行は無い
  const all = [];
  for (const [i, id] of ["first", "often", "also", "deep"].entries()) {
    await go(id);
    const rail = [...doc().querySelectorAll(".nu-rail-d2 .nu-rail-item")].map((r) => r.textContent);
    check(`${id}: 一覧と中身がそろう`, at() === i && rail.length === cards().length && rail.length >= 8, [at(), rail, cards().map((c) => c.id)]);
    check(`${id}: 名前がある`, rail.every((name) => name && !/^[a-z]+[A-Z]|settings\./.test(name)), rail);
    all.push(...cards().map((c) => c.id), ...[...doc().querySelectorAll("setting-control")].filter((c) => c.getBoundingClientRect().height).map((c) => c.id));
  }
  check("同じものが、二か所に無い", new Set(all).size === all.length, all.filter((x, i) => all.indexOf(x) !== i));

  // じかに開いても同じ。見えるかどうかが、あとから決まる一枚がある(サイト専用のコンテナー)
  for (const id of ["often", "also"]) {
    await open(`#${id}`);
    const rail = doc().querySelectorAll(".nu-rail-d2 .nu-rail-item").length;
    check(`${id}: じかに開いても、一覧と中身がそろう`, rail === cards().length && rail >= 8, [rail, cards().map((c) => c.id)]);
  }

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

  // 前に見ていた章から
  await open("#first");
  doc().querySelectorAll(".nu-rail-d1 > .nu-rail-item")[1].click();
  await sleep(300);
  await open();
  check("次に開いたら、前に見ていた章から", at() === 1, at());

  // 一枚の名前でも、前の節の名前でも行ける
  await open("#newtab");
  const lit = await until("一枚が塗られる", () => doc().querySelector("[data-found]"));
  check("新しいタブの歯車から来たら、その一枚へ", lit.id === "g-newtab" && at() === 2, [lit.id, at()]);
  await open();
  check("一枚を見に来ただけなら、覚えている章は変わらない", at() === 1, at());

  // 翻訳の行は、noraneko の言葉で一つだけ
  check("翻訳の行は一つ", doc().getElementById("browser.translations.automaticallyPopup") && !doc().getElementById("setting-control-offerTranslations"), null);
  await go("look");
  check("前の節の名前でも着く", at() === 0, at());
  gBrowser.removeTab(tab);
  return JSON.stringify({ steps });
})();
