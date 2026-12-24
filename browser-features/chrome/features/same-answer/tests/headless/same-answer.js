// 三つのサイトで同じ答えを出したら、一度だけ、小さな吹き出しで聞く(docs/decisions/0022)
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
  const ask = () => document.getElementById("nora-same-answer");
  const opened = () => ask()?.state === "open" && ask();
  const button = (name) => ask()?.querySelector(`moz-button.${name}`);
  const press = async (name) => (await until(`${name} の札`, () => button(name)?.buttonEl)).click();
  const cps = Cc["@mozilla.org/content-pref/service;1"].getService(Ci.nsIContentPrefService2);
  const { ZoomUI } = ChromeUtils.importESModule("resource:///modules/ZoomUI.sys.mjs");
  const zoom = (host, value) => new Promise((r) => cps.set(`https://${host}/`, "browser.content.full-zoom", value, Cu.createLoadContext(), { handleCompletion: r }));
  const principal = (host, attrs = {}) => Services.scriptSecurityManager.createContentPrincipal(Services.io.newURI(`https://${host}`), attrs);
  const deny = (host, attrs) => Services.perms.addFromPrincipal(principal(host, attrs), "desktop-notification", Services.perms.DENY_ACTION);
  const system = Services.scriptSecurityManager.getSystemPrincipal();

  // 1. 拡大。二つまでは黙っている
  check("初めは何も無い", !ask(), null);
  await zoom("a.example", 1.2);
  await zoom("www.b.example", 1.2);
  await zoom("b.example", 1.2); // 同じサイト
  await sleep(QUIET);
  check("二つのサイトでは、聞かない", !ask(), ask()?.textContent);
  await zoom("c.example", 1.1);
  await zoom("c.example", 1.2); // 押しているあいだは待つ
  check("手が止まるまでは、聞かない", !ask(), null);
  gURLBar.focus();
  await sleep(QUIET);
  check("アドレスバーに打っているあいだは、待つ", !ask(), null);
  gBrowser.selectedBrowser.focus();
  await until("手があいたら聞く", opened);
  const text = ask().textContent;
  check("どこで、いくつにしていて、ほかはいまいくつか", ["120%", "100%", "a.example", "b.example", "c.example"].every((s) => text.includes(s)), text);
  check("札にも、押したらどうなるかが書いてある", button("yes").label.includes("120%") && button("no").label.includes("100%"), [button("yes").label, button("no").label]);
  check("焦点は、頁のまま", document.activeElement === gBrowser.selectedBrowser, document.activeElement?.id);
  const box = ask().getBoundingClientRect();
  check("窓の中に収まる", box.width > 200 && box.left >= 0 && box.right <= innerWidth && box.bottom <= innerHeight, box);

  // 2. 押すとそうなる。もう一度押すと戻る
  await press("yes");
  await until("ほかのサイトも 120%", async () => (await ZoomUI.getGlobalValue()) === 1.2);
  await until("戻す札だけになる", () => button("undo") && !button("yes") && !button("no"));
  check("開いたまま、済んだことを言う", opened() && !ask().textContent.includes("a.example"), ask()?.textContent);
  await press("undo");
  await until("もとに戻る", async () => (await ZoomUI.getGlobalValue()) === 1);
  await until("戻したら、片づく", () => !ask());
  await zoom("d.example", 1.2);
  await sleep(QUIET);
  check("四つめでは、もう聞かない", !ask(), null);

  // 3. 断った通知。割れているあいだは聞かず、プライベートな窓の分は数えない
  Services.perms.addFromPrincipal(principal("chat.example"), "desktop-notification", Services.perms.ALLOW_ACTION);
  deny("a.example");
  deny("b.example");
  deny("p.example", { privateBrowsingId: 1 });
  await sleep(QUIET);
  check("プライベートな窓の答えは、数えない", !ask(), null);
  deny("c.example");
  await until("三つめで聞く", opened);
  const tab = gBrowser.addTab("about:blank", { triggeringPrincipal: system });
  gBrowser.selectedTab = tab;
  await until("別のタブへ行ったら、片づく", () => !ask());
  gBrowser.removeTab(tab);
  check("押さなければ、何も変わらない", Services.prefs.getIntPref("permissions.default.desktop-notification") === 0, null);

  // 4. 見のがしても、設定のロビーにある。戻した拡大は、もう出ない
  const settings = gBrowser.addTab("about:nora:settings", { triggeringPrincipal: system });
  gBrowser.selectedTab = settings;
  const doc = () => settings.linkedBrowser.contentDocument;
  const rows = () => [...(doc()?.querySelectorAll("[data-same] .nu-row") ?? [])];
  await until("設定のロビーに出る", () => rows().length);
  check("通知の一つだけ", rows().length === 1 && rows()[0].textContent.includes("a.example"), rows().map((r) => r.textContent));
  rows()[0].querySelector("button").click();
  await until("はじめから断る", () => Services.prefs.getIntPref("permissions.default.desktop-notification") === 2);
  await until("もとに戻せる", () => rows()[0]?.querySelectorAll("button").length === 1);
  rows()[0].querySelector("button").click();
  await until("戻したら消える", () => !rows().length && Services.prefs.getIntPref("permissions.default.desktop-notification") === 0);

  // 5. 設定で決めたら、下の Firefox の部品も変わる
  Services.prefs.clearUserPref("noraneko.same.left");
  settings.linkedBrowser.reload();
  await until("大きさの行", () => rows().find((r) => r.textContent.includes("120%")));
  const go = (hash) => (settings.linkedBrowser.contentWindow.location.hash = hash);
  go("often");
  const select = () => doc().getElementById("setting-control-defaultZoom")?.querySelector("moz-select");
  await until("既定のズーム", () => select()?.value);
  check("初めは 100%", Number(select().value) === 100, select().value);
  go("");
  (await until("ロビーの行", () => rows().find((r) => r.textContent.includes("120%")))).querySelector("button.primary").click();
  await until("決まる", async () => (await ZoomUI.getGlobalValue()) === 1.2);
  go("often");
  await until("既定のズームが 120% に", () => Number(select()?.value) === 120);
  steps.push("下の行も、そろって変わる");
  gBrowser.removeTab(settings);

  // 6. パスワード。マスターパスワードを訊かずに数える
  for (const host of ["a.example", "b.example", "c.example"]) Services.logins.setLoginSavingEnabled(`https://${host}`, false);
  Services.prefs.setBoolPref("signon.rememberSignons", true); // 試験の仕掛けが切っている
  Services.logins.setLoginSavingEnabled("https://e.example", false);
  await until("保存しない、が三つで聞く", opened);
  await press("yes");
  await until("もう聞かない", () => !Services.prefs.getBoolPref("signon.rememberSignons"));
  await until("戻す札になる", () => button("undo"));
  await press("undo");
  await until("戻る", () => !ask());
  check("戻した", Services.prefs.getBoolPref("signon.rememberSignons"), null);

  // 7. いまのまま、と返したら、設定にも出ない。ほかの所を押しただけなら、設定には残る
  const { look } = ChromeUtils.importESModule("resource://noraneko/modules/SameAnswers.sys.mjs");
  const refuse = (type) => ["a.example", "b.example", "c.example"].forEach((host) => Services.perms.addFromPrincipal(principal(host), type, Services.perms.DENY_ACTION));
  refuse("camera");
  await until("カメラ", opened);
  await press("no");
  await until("閉じる", () => !ask());
  check("もう、どこにも出ない", !(await look("camera")) && Services.prefs.getIntPref("permissions.default.camera") === 0, null);
  refuse("microphone");
  (await until("マイク", opened)).hidePopup();
  await until("片づく", () => !ask());
  check("設定には残る", (await look("microphone"))?.sites.length === 3, null);

  // 8. 切ってあれば、聞かない
  Services.prefs.setBoolPref("noraneko.same.ask", false);
  refuse("geo");
  await sleep(QUIET);
  check("切ってあれば、吹き出しは出ない", !ask(), ask()?.textContent);
  return JSON.stringify({ steps });
})();
