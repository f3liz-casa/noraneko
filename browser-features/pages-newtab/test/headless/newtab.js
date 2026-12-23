// 新しいタブ: 閉じたタブに途中から戻れることと、メモが残ること(docs/decisions/0012)
return (async () => {
  const gb = window.gBrowser;
  const sys = Services.scriptSecurityManager.getSystemPrincipal();
  const steps = [];
  const check = (name, ok, seen) => {
    if (!ok) throw new Error(`${name}: ${JSON.stringify(seen)}`);
    steps.push(name);
  };
  const until = async (name, f) => {
    for (let i = 0; i < 100; i++) {
      const v = f();
      if (v) return v;
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error(`${name}: 10 秒待っても来なかった`);
  };

  // 小さなサイト
  const server = Cc["@mozilla.org/network/server-socket;1"].createInstance(Ci.nsIServerSocket);
  server.init(-1, true, -1);
  server.asyncListen({
    onSocketAccepted(_s, transport) {
      const input = transport.openInputStream(0, 0, 0);
      const output = transport.openOutputStream(Ci.nsITransport.OPEN_BLOCKING, 0, 0);
      const text = Cc["@mozilla.org/scriptableinputstream;1"].createInstance(Ci.nsIScriptableInputStream);
      text.init(input);
      input.asyncWait({
        onInputStreamReady() {
          try {
            const path = /^GET (\S+)/.exec(text.read(text.available()))?.[1] ?? "/";
            const body = `<!doctype html><title>page ${path}</title>${path}`;
            const reply = `HTTP/1.1 200 OK\r\nContent-Type: text/html\r\nContent-Length: ${body.length}\r\nConnection: close\r\n\r\n${body}`;
            output.write(reply, reply.length);
            output.close();
          } catch {}
        },
      }, 0, 0, Services.tm.currentThread);
    },
    onStopListening() {},
  });
  const url = (path) => `http://read.localhost:${server.port}/${path}`;
  const at = (tab, path) => () => tab.linkedBrowser.currentURI.spec === url(path) && tab.label === `page /${path}` && !tab.hasAttribute("busy");

  const openNewTab = async () => {
    const tab = gb.addTab("about:newtab", { triggeringPrincipal: sys });
    gb.selectedTab = tab;
    const doc = await until("新しいタブが開く", () => tab.linkedBrowser.contentDocument?.querySelector(".nt-note") && tab.linkedBrowser.contentDocument);
    return { tab, doc };
  };

  // 二つ目の頁まで進んで、閉じる
  const reading = gb.addTab(url("one"), { triggeringPrincipal: sys });
  gb.selectedTab = reading;
  await until("一つ目", at(reading, "one"));
  reading.linkedBrowser.fixupAndLoadURIString(url("two"), { triggeringPrincipal: sys });
  await until("二つ目", at(reading, "two"));
  const flusher = "browser/components/sessionstore/TabStateFlusher.sys.mjs";
  const { TabStateFlusher } = ChromeUtils.importESModule(`moz-src:///${flusher}`);
  await TabStateFlusher.flush(reading.linkedBrowser);
  gb.removeTab(reading);

  const first = await openNewTab();
  const row = await until("閉じたタブが「さっきの続き」に出る", () =>
    [...first.doc.querySelectorAll(".nt-recent-row")].find((a) => a.href === url("two")));
  check("閉じた、と書いてある", /閉じた|Closed/.test(row.textContent), row.textContent);
  const count = gb.tabs.length;
  row.click();
  const back = await until("途中から戻る", () => gb.selectedTab !== first.tab && gb.selectedTab);
  await until("同じ頁", at(back, "two"));
  await until("新しいタブと入れ替わる", () => gb.tabs.length === count);
  check("戻る履歴も残っている", back.linkedBrowser.canGoBack, back.linkedBrowser.canGoBack);

  // メモ
  const second = await openNewTab();
  const note = second.doc.querySelector(".nt-note");
  const words = `メモ ${Date.now()}`;
  note.value = words;
  note.dispatchEvent(new second.doc.defaultView.InputEvent("input", { bubbles: true }));
  const path = PathUtils.join(PathUtils.profileDir, "noraneko-newtab.json");
  let saved = null;
  for (let i = 0; i < 50 && saved !== words; i++) {
    await new Promise((r) => setTimeout(r, 100));
    saved = (await IOUtils.readJSON(path).catch(() => ({}))).np_note_v1;
  }
  check("メモが file に残る", saved === words, saved);
  gb.removeTab(second.tab);
  const third = await openNewTab();
  await until("開き直してもメモがある", () => third.doc.querySelector(".nt-note").value === words);
  steps.push("開き直してもメモがある");

  server.close();
  return JSON.stringify({ steps });
})();
