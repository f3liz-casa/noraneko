// 三つのサイトで同じ答えを出したら、一度だけ、アドレスバーの中で言う(docs/decisions/0022)
return (async () => {
  const steps = [];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (name, get) => {
    let v;
    for (let i = 0; i < 100 && !(v = await get()); i++) await sleep(50);
    if (!v) throw new Error(`${name}: 待っても来なかった`);
    return v;
  };
  const check = (name, ok, seen) => {
    if (!ok) throw new Error(`${name}: ${JSON.stringify(seen)}`);
    steps.push(name);
  };
  const QUIET = 2300; // 手が止まるのを待つ 1.5 秒より長く
  const ask = document.getElementById("nora-same-answer");
  const cps = Cc["@mozilla.org/content-pref/service;1"].getService(Ci.nsIContentPrefService2);
  const { ZoomUI } = ChromeUtils.importESModule("resource:///modules/ZoomUI.sys.mjs");
  const zoom = (host, value) => new Promise((r) => cps.set(`https://${host}/`, "browser.content.full-zoom", value, Cu.createLoadContext(), { handleCompletion: r }));
  const principal = (host, attrs = {}) => Services.scriptSecurityManager.createContentPrincipal(Services.io.newURI(`https://${host}`), attrs);
  const deny = (host, attrs) => Services.perms.addFromPrincipal(principal(host, attrs), "desktop-notification", Services.perms.DENY_ACTION);
  const system = Services.scriptSecurityManager.getSystemPrincipal();

  // 1. 拡大。二つまでは黙っている
  check("初めは何も無い", ask && ask.hidden, null);
  await zoom("a.example", 1.2);
  await zoom("www.b.example", 1.2);
  await zoom("b.example", 1.2); // 同じサイト
  await sleep(QUIET);
  check("二つのサイトでは、言わない", ask.hidden, ask.getAttribute("aria-label"));
  await zoom("c.example", 1.1);
  await zoom("c.example", 1.2); // 押しているあいだは待つ
  check("手が止まるまでは、言わない", ask.hidden, null);
  await until("三つめで言う", () => !ask.hidden);
  check("いくつにするかと、どこでのことかが書いてある", ask.getAttribute("aria-label").includes("120%") && ["a.example", "b.example", "c.example"].every((s) => ask.getAttribute("tooltiptext").includes(s)), ask.getAttribute("tooltiptext"));
  const [bar, box] = [document.getElementById("urlbar").getBoundingClientRect(), ask.getBoundingClientRect()];
  check("アドレスバーの中に収まる", box.left > bar.left && box.right < bar.right && box.top >= bar.top && box.bottom <= bar.bottom, [bar, box]);

  // 2. 押すとそうなる。もう一度押すと戻る
  ask.click();
  await until("どのサイトも 120%", async () => (await ZoomUI.getGlobalValue()) === 1.2);
  await until("戻す、になる", () => ask.getAttribute("tooltiptext").length && !ask.getAttribute("tooltiptext").includes("a.example"));
  ask.click();
  await until("もとに戻る", async () => (await ZoomUI.getGlobalValue()) === 1);
  await until("戻したら消える", () => ask.hidden);
  await zoom("d.example", 1.2);
  await sleep(QUIET);
  check("四つめでは、もう言わない", ask.hidden, null);

  // 3. 断った通知。割れているあいだは言わず、プライベートな窓の分は数えない
  Services.perms.addFromPrincipal(principal("chat.example"), "desktop-notification", Services.perms.ALLOW_ACTION);
  deny("a.example");
  deny("b.example");
  deny("p.example", { privateBrowsingId: 1 });
  await sleep(QUIET);
  check("プライベートな窓の答えは、数えない", ask.hidden, null);
  deny("c.example");
  await until("三つめで言う", () => !ask.hidden);
  const tab = gBrowser.addTab("about:blank", { triggeringPrincipal: system });
  gBrowser.selectedTab = tab;
  await until("別のタブへ行ったら、消える", () => ask.hidden);
  gBrowser.removeTab(tab);
  check("押さなければ、何も変わらない", Services.prefs.getIntPref("permissions.default.desktop-notification") === 0, null);

  // 4. 見のがしても、設定の頭にある。戻した拡大は、もう出ない
  const settings = gBrowser.addTab("about:nora:settings#often", { triggeringPrincipal: system });
  gBrowser.selectedTab = settings;
  const doc = () => settings.linkedBrowser.contentDocument;
  const rows = () => [...(doc()?.querySelectorAll("[data-same] .nu-row") ?? [])];
  await until("設定の頭に出る", () => rows().length);
  check("通知の一つだけ", rows().length === 1 && rows()[0].textContent.includes("a.example"), rows().map((r) => r.textContent));
  rows()[0].querySelector("button").click();
  await until("はじめから断る", () => Services.prefs.getIntPref("permissions.default.desktop-notification") === 2);
  await until("もとに戻せる", () => rows()[0]?.querySelectorAll("button").length === 1);
  rows()[0].querySelector("button").click();
  await until("戻したら消える", () => !rows().length && Services.prefs.getIntPref("permissions.default.desktop-notification") === 0);

  // 5. 設定で決めたら、下の Firefox の部品も変わる
  Services.prefs.clearUserPref("noraneko.same.left");
  settings.linkedBrowser.reload();
  const row = await until("大きさの行", () => rows().find((r) => r.textContent.includes("120%")));
  const select = () => doc().getElementById("setting-control-defaultZoom")?.querySelector("moz-select");
  await until("既定のズーム", () => select()?.value);
  check("初めは 100%", Number(select().value) === 100, select().value);
  row.querySelector("button").click();
  await until("既定のズームが 120% に", () => Number(select()?.value) === 120);
  steps.push("下の行も、そろって変わる");
  gBrowser.removeTab(settings);

  // 6. パスワード。マスターパスワードを訊かずに数える
  for (const host of ["a.example", "b.example", "c.example"]) Services.logins.setLoginSavingEnabled(`https://${host}`, false);
  Services.prefs.setBoolPref("signon.rememberSignons", true); // 試験の仕掛けが切っている
  Services.logins.setLoginSavingEnabled("https://e.example", false);
  await until("保存しない、が三つで言う", () => !ask.hidden);
  ask.click();
  await until("もう聞かない", () => !Services.prefs.getBoolPref("signon.rememberSignons"));
  await until("戻す、になる", () => !ask.getAttribute("tooltiptext").includes("a.example"));
  ask.click();
  await until("戻る", () => ask.hidden);

  // 7. 切ってあれば、言わない
  Services.prefs.setBoolPref("noraneko.same.ask", false);
  for (const host of ["a.example", "b.example", "c.example"]) Services.perms.addFromPrincipal(principal(host), "geo", Services.perms.DENY_ACTION);
  await sleep(QUIET);
  check("切ってあれば、アドレスバーでは言わない", ask.hidden, ask.getAttribute("aria-label"));
  return JSON.stringify({ steps });
})();
