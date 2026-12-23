// ページを一つのアプリとして開いて、戻す(docs/decisions/0016)。登録の置き場所は runner が XDG_DATA_HOME で隔離する。
return (async () => {
  const gb = window.gBrowser;
  const steps = [];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const check = (name, got, want) => {
    if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${name}: ${JSON.stringify(got)}(ほしいのは ${JSON.stringify(want)})`);
    steps.push(name);
  };
  const until = async (name, f) => {
    for (let i = 0; i < 80; i++) {
      const v = await f();
      if (v) return v;
      await sleep(100);
    }
    throw new Error(`${name}: 8 秒待っても来なかった`);
  };
  const data = Services.env.get("XDG_DATA_HOME");
  if (!data.includes("xdg-data")) throw new Error("登録の置き場所が隔離されていない");

  // 小さな server。manifest を持つページを一つ
  const server = Cc["@mozilla.org/network/server-socket;1"].createInstance(Ci.nsIServerSocket);
  server.init(-1, true, -1);
  const files = {
    "/": ["text/html", `<!doctype html><meta charset=utf-8><title>ゆず便り 受信箱</title><link rel=manifest href=/m.json><p>こんにちは`],
    "/m.json": ["application/manifest+json", JSON.stringify({ name: "ゆず便り", start_url: "/", scope: "/", display: "standalone" })],
  };
  server.asyncListen({
    onSocketAccepted(_s, transport) {
      const input = transport.openInputStream(0, 0, 0).QueryInterface(Ci.nsIAsyncInputStream);
      const output = transport.openOutputStream(Ci.nsITransport.OPEN_BLOCKING, 0, 0);
      input.asyncWait((stream) => {
        try {
          const reader = Cc["@mozilla.org/scriptableinputstream;1"].createInstance(Ci.nsIScriptableInputStream);
          reader.init(stream);
          const path = reader.read(stream.available()).split(" ")[1];
          const [type, body] = files[path] ?? ["text/plain", ""];
          const bytes = String.fromCharCode(...new TextEncoder().encode(body));
          const text = `HTTP/1.1 200 OK\r\nContent-Type: ${type}\r\nContent-Length: ${bytes.length}\r\nConnection: close\r\n\r\n${bytes}`;
          output.write(text, text.length);
        } catch {}
        output.close();
      }, 0, 0, Services.tm.mainThread);
    },
    onStopListening() {},
  });
  const url = `http://localhost:${server.port}/`;

  check("Firefox の仕組みが使える", Services.prefs.getBoolPref("browser.taskbarTabs.enabled"), true);
  const tab = gb.addTab(url, { triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal() });
  gb.selectedTab = tab;
  await until("ページ", () => tab.label === "ゆず便り 受信箱");
  check("アドレスバーにボタンは出ない", getComputedStyle(document.getElementById("taskbar-tabs-button")).display, "none");

  const menu = document.getElementById("tabContextMenu");
  const openMenu = async (on) => {
    const shown = new Promise((r) => menu.addEventListener("popupshown", r, { once: true }));
    on.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2, view: window }));
    if (menu.state === "closed") menu.openPopup(on, "after_start", 0, 0, true, false, new MouseEvent("contextmenu"));
    await shown;
    return document.getElementById("nora-open-as-app");
  };
  let item = await openMenu(tab);
  check("右クリックに一行", [item.hidden, item.label.length > 0], [false, true]);
  const { BrowserWindowTracker } = ChromeUtils.importESModule("resource:///modules/BrowserWindowTracker.sys.mjs");
  menu.activateItem(item);
  const app = await until("アプリの窓", () => BrowserWindowTracker.getOrderedWindows().find((w) => w.document.documentElement.hasAttribute("taskbartab")));
  await until("ページごと移る", () => app.gBrowser.selectedBrowser.contentTitle === "ゆず便り 受信箱");
  check("タブからは出ていった", tab.isConnected, false);
  check("アプリの窓に、机は無い", [!!app.document.getElementById("nora-desk-button"), app.document.documentElement.hasAttribute("nora-desk")], [false, false]);

  const dir = PathUtils.join(data, "applications");
  const entries = () => IOUtils.getChildren(dir, { ignoreAbsent: true });
  const [entry] = await until("OS への登録", async () => { const e = await entries(); return e.length && e; });
  const text = await IOUtils.readUTF8(entry);
  check("登録の名前は manifest から", /^Name=(.*)$/m.exec(text)[1], "ゆず便り");
  check("登録から、このプロファイルのこのアプリが開く", [text.includes("-taskbar-tab"), text.includes(PathUtils.profileDir)], [true, true]);

  const back = app.document.getElementById("taskbar-tabs-button");
  check("戻るボタンはアプリの窓にある", [app.getComputedStyle(back).display !== "none", back.getAttribute("tooltiptext").length > 0], [true, true]);
  back.dispatchEvent(new app.MouseEvent("click", { bubbles: true, button: 0, view: app }));
  await until("タブに戻る", () => gb.tabs.some((t) => t.label === "ゆず便り 受信箱"));
  await until("登録が消える", async () => (await entries()).length === 0);
  steps.push("タブに戻り、登録も消える");

  item = await openMenu(gb.addTrustedTab("about:blank"));
  check("ウェブでないページには出ない", item.hidden, true);
  menu.hidePopup();
  server.close();
  return JSON.stringify({ steps, entry: text });
})();
