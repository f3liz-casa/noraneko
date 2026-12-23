// カメラを使っている印を見張る。合わない段は throw する = 試験が落ちる。
//   にせのカメラを本物の getUserMedia で開いて、
//   - アドレスバーの印とタブの印の両方が付くこと(162 は状態を <browser> から読む)
//   - タブを切り替えると、印もそのタブのものになること
//   - 窓を移しても、ページを移っても、止めても、印が合っていること
return (async () => {
  const gb = window.gBrowser;
  const sys = Services.scriptSecurityManager.getSystemPrincipal();
  const { SitePermissions } = ChromeUtils.importESModule("resource:///modules/SitePermissions.sys.mjs");
  const { webrtcUI } = ChromeUtils.importESModule("resource:///modules/webrtcUI.sys.mjs");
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

  // getUserMedia は安全な文脈でしか動かないので、127.0.0.1 に小さな台を立てる
  const body = "<!doctype html><title>cam</title><script>navigator.mediaDevices.getUserMedia({ video: true }).then((s) => { window.s = s; document.title = 'on'; }, (e) => { document.title = String(e); })</script>";
  const server = Cc["@mozilla.org/network/server-socket;1"].createInstance(Ci.nsIServerSocket);
  server.init(-1, true, -1);
  server.asyncListen({
    onSocketAccepted(_s, transport) {
      const input = transport.openInputStream(0, 0, 0).QueryInterface(Ci.nsIAsyncInputStream);
      const output = transport.openOutputStream(Ci.nsITransport.OPEN_BLOCKING, 0, 0);
      input.asyncWait({
        onInputStreamReady() {
          const text = `HTTP/1.1 200 OK\r\nContent-Type: text/html\r\nContent-Length: ${body.length}\r\nConnection: close\r\n\r\n${body}`;
          try { output.write(text, text.length); } finally { output.close(); }
        },
      }, 0, 0, Services.tm.mainThread);
    },
    onStopListening() {},
  });
  const url = `http://127.0.0.1:${server.port}/`;

  // にせの機器でも、本物と同じ許しと印の道を通す
  const prefs = ["media.navigator.streams.fake", "media.navigator.permission.fake"];
  for (const p of prefs) Services.prefs.setBoolPref(p, true);
  const principal = Services.scriptSecurityManager.createContentPrincipalFromOrigin(url.slice(0, -1));
  SitePermissions.setForPrincipal(principal, "camera", SitePermissions.ALLOW);

  const icon = (win = window) => win.document.getElementById("webrtc-sharing-icon").getAttribute("sharing");
  try {
    const cam = gb.addTab(url, { triggeringPrincipal: sys });
    gb.selectedTab = cam;
    await until("カメラを開く", () => cam.label === "on");
    await until("タブの印", () => cam.getAttribute("sharing") === "camera");
    check("アドレスバーにも印が付く", icon(), "camera");

    const other = gb.addTab("data:text/html,<title>other</title>", { triggeringPrincipal: sys });
    gb.selectedTab = other;
    await until("ほかのタブでは消える", () => icon() === null);
    gb.selectedTab = cam;
    await until("戻ると付く", () => icon() === "camera");
    steps.push("タブを切り替えると、印もそのタブのものになる");

    const win = gb.replaceTabWithWindow(cam);
    await until("窓を移す", () => win.gBrowserInit?.delayedStartupFinished && !win.gBrowserInit.isAdoptingTab());
    const there = win.gBrowser.selectedTab;
    await until("移った窓でも印が付く", () => there.getAttribute("sharing") === "camera" && icon(win) === "camera");
    steps.push("窓を移しても印が付いたまま");

    webrtcUI.clearPermissionsAndStopSharing(["camera"], there.linkedBrowser);
    await until("止めると消える", () => !there.hasAttribute("sharing") && icon(win) === null);
    steps.push("止めると消える");
    win.close();

    SitePermissions.setForPrincipal(principal, "camera", SitePermissions.ALLOW);
    const again = gb.addTab(url, { triggeringPrincipal: sys });
    gb.selectedTab = again;
    await until("もう一度カメラを開く", () => again.getAttribute("sharing") === "camera" && icon() === "camera");
    again.linkedBrowser.fixupAndLoadURIString("data:text/html,<title>gone</title>", { triggeringPrincipal: sys });
    await until("ページを移ると消える", () => again.label === "gone" && !again.hasAttribute("sharing") && icon() === null);
    steps.push("ページを移ると消える");
  } finally {
    server.close();
    for (const p of prefs) Services.prefs.clearUserPref(p);
  }
  return JSON.stringify({ steps: steps.length, last: steps.at(-1) });
})();
