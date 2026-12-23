// site-accounts を本物の窓で通す。Marionette の chrome context で走る(tools/scripts/tabbrowser-headless.rb)。
// 小さな HTTP server を中で立てて、*.localhost を「サイト」にする(Firefox は *.localhost を自分に向ける)。
// 合わない段は throw する = 試験が落ちる。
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
    for (let i = 0; i < 100; i++) {
      if (f()) return;
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error(`${name}: 10 秒待っても来なかった`);
  };

  const CIS = window.ContextualIdentityService;
  const [one, two] = CIS.getPublicIdentities().map((i) => i.userContextId);
  const nameOf = (id) => CIS.getUserContextLabel(id);

  // 来た cookie をそのまま題にして返す。cookie が無ければ配る = 一つのコンテナーに一つの「ログイン」
  let visitors = 0;
  const server = Cc["@mozilla.org/network/server-socket;1"].createInstance(Ci.nsIServerSocket);
  server.init(-1, true, -1);
  server.asyncListen({
    onSocketAccepted(_server, transport) {
      const input = transport.openInputStream(0, 0, 0);
      const output = transport.openOutputStream(Ci.nsITransport.OPEN_BLOCKING, 0, 0);
      const text = Cc["@mozilla.org/scriptableinputstream;1"].createInstance(Ci.nsIScriptableInputStream);
      text.init(input);
      input.asyncWait({
        onInputStreamReady() {
          try {
            const who = /^cookie:.*user=(\w+)/im.exec(text.read(text.available()))?.[1] ?? `user${++visitors}`;
            const body = `<!doctype html><title>${who}</title>${who}`;
            const reply = `HTTP/1.1 200 OK\r\nContent-Type: text/html\r\nSet-Cookie: user=${who}; Max-Age=9999\r\nContent-Length: ${body.length}\r\nConnection: close\r\n\r\n${body}`;
            output.write(reply, reply.length);
            output.close();
          } catch {}
        },
      }, 0, 0, Services.tm.currentThread);
    },
    onStopListening() {},
  });

  const page = `http://shop.localhost:${server.port}/cart`;
  const loaded = (tab) => () => /^user\d+$/.test(tab.label) && !tab.hasAttribute("busy");
  const open = async (url, userContextId = 0) => {
    const tab = gb.addTab(url, { triggeringPrincipal: sys, userContextId });
    gb.selectedTab = tab;
    await until(`${url} を読む`, loaded(tab));
    return tab;
  };

  const mark = document.getElementById("nora-site-accounts");
  const native = document.getElementById("userContext-icons");
  const popup = document.getElementById("userContext-indicator-menu") ?? document.getElementById("nora-site-accounts-menu");
  const shown = () => ({ mark: !mark.hidden, native: !native.hidden });
  const openMenu = async (anchor) => {
    const done = new Promise((r) => popup.addEventListener("popupshown", r, { once: true }));
    anchor.dispatchEvent(new MouseEvent("click", { bubbles: true, button: 0 }));
    await done;
  };
  const closeMenu = async () => {
    const done = new Promise((r) => popup.addEventListener("popuphidden", r, { once: true }));
    popup.hidePopup();
    await done;
  };
  const used = () => [...popup.querySelectorAll(":scope > [data-usercontextid]")];
  const others = () => [...popup.querySelectorAll(":scope > menu [data-usercontextid]")];
  const ids = (rows) => rows.map((r) => Number(r.getAttribute("data-usercontextid")));
  const choose = async (row) => {
    row.doCommand();
    await closeMenu();
  };

  // 一つのアカウントだけのサイトでは、何も出ない
  const plain = await open(page);
  check("アカウントが一つなら印は出ない", shown(), { mark: false, native: false });

  // Firefox のいつもの道で、二つ目のコンテナーを使う
  const first = await open(page, two);
  check("コンテナーのタブには Firefox の印だけ", shown(), { mark: false, native: true });
  check("ログインが分かれている", plain.label !== first.label, true);

  gb.selectedTab = plain;
  await until("コンテナー無しのタブに印が出る", () => shown().mark);
  check("Firefox の印は出ない", shown(), { mark: true, native: false });

  // 印から: 使っているものが先、まだのものは中に
  await openMenu(mark);
  check("使っているコンテナー", ids(used()), [0, two]);
  check("いまのタブは押せない", used().map((r) => r.getAttribute("disabled") === "true"), [true, false]);
  check("まだのコンテナーは中に", ids(others()).includes(one), true);
  check("使っているものは中に無い", ids(others()).includes(two), false);

  // 同じページがもう開いていれば、そのタブへ
  let count = gb.tabs.length;
  await choose(used()[1]);
  check("開いているタブへ移る", gb.selectedTab === first, true);
  check("タブは増えない", gb.tabs.length, count);

  // Firefox の印からも同じ menu。まだのコンテナーを選ぶと、隣に開く
  await openMenu(native);
  check("Firefox の印からも並ぶ", ids(used()), [0, two]);
  await choose(others().find((r) => Number(r.getAttribute("data-usercontextid")) === one));
  const second = gb.selectedTab;
  await until("新しいコンテナーで読む", loaded(second));
  check("選んだコンテナーで開く", second.userContextId, one);
  check("同じページ", second.linkedBrowser.currentURI.spec, page);
  check("元のタブの隣", gb.tabs.indexOf(second), gb.tabs.indexOf(first) + 1);
  check("三つ目のログイン", new Set([plain, first, second].map((t) => t.label)).size, 3);
  check("中身も選んだコンテナー", second.linkedBrowser.contentPrincipal.originAttributes.userContextId, one);

  // 同じページでも、コンテナーが違えば重複ではない(「重複したタブを閉じる」が、もう一つのアカウントを閉じない)
  check("別のアカウントは重複に数えない", gb.getDuplicateTabsToClose(first).length, 0);
  check("窓ぜんぶの重複にも数えない", gb.getAllDuplicateTabsToClose().filter((t) => [plain, first, second].includes(t)).length, 0);
  const twin = await open(page, two);
  check("同じコンテナーの同じページは重複", gb.getDuplicateTabsToClose(first).map((t) => t === twin), [true]);
  gb.removeTab(twin);

  // 違うページなら、そのページを開く
  const other = await open(`http://shop.localhost:${server.port}/orders`);
  count = gb.tabs.length;
  await openMenu(mark);
  await choose(used().find((r) => Number(r.getAttribute("data-usercontextid")) === two));
  await until("別のページを読む", loaded(gb.selectedTab));
  check("別のページは新しいタブで", [gb.tabs.length, gb.selectedTab.userContextId], [count + 1, two]);
  check("同じアカウントのまま", gb.selectedTab.label, first.label);

  // ほかのサイトと about: では出ない
  await open(`http://news.localhost:${server.port}/`);
  check("ほかのサイトには出ない", shown(), { mark: false, native: false });
  gb.selectedTab = gb.addTab("about:blank", { triggeringPrincipal: sys });
  check("about: には出ない", shown(), { mark: false, native: false });

  // 同じサイトのタブを閉じても、cookie が残っていれば出る
  gb.selectedTab = other;
  for (const tab of [...gb.tabs]) if (tab.userContextId) gb.removeTab(tab);
  check("タブを閉じても覚えている", shown().mark, true);

  // コンテナーを消したら、印も消える
  CIS.remove(one);
  check("まだ二つ目がある", shown().mark, true);
  CIS.remove(two);
  await until("使っているコンテナーが無くなれば消える", () => !shown().mark);

  // サイトを一つのコンテナーに結んであるとき(Firefox 162 から)
  if (CIS.setSiteAssociation) {
    const pref = "privacy.containers.switchDuringNavigation.enabled";
    Services.prefs.setBoolPref(pref, true);
    const bound = CIS.create("結んだ先", "circle", "red").userContextId;
    const free = CIS.create("べつ", "circle", "blue").userContextId;
    CIS.setSiteAssociation("shop.localhost", bound);
    await openMenu(document.getElementById("userContext-icons")); // 印の無いタブでも、menu は同じ中身を作る
    const pick = (id) => others().find((r) => Number(r.getAttribute("data-usercontextid")) === id);
    check("結んだ先だけ選べる", [bound, free].map((id) => pick(id).getAttribute("disabled") === "true"), [false, true]);
    const unbind = [...popup.querySelectorAll(":scope > menuitem[data-nora-site-accounts]")].at(-1);
    await choose(unbind);
    check("結びを外せる", !CIS.getSiteAssociation("shop.localhost"), true);
    Services.prefs.clearUserPref(pref);
  }

  server.close();
  return JSON.stringify({ steps: steps.length, last: steps.at(-1), menu: popup.id });
})();
