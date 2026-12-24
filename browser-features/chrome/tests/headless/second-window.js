// 二枚目の窓でも、機能が全部立ち上がる。最初の窓は SessionStore の復元を待ってから始まるので、
// 「まだ窓の用意ができていない」不具合は、二枚目からだけに出る。
return (async () => {
  const storage = Cc["@mozilla.org/consoleAPI-storage;1"].getService(Ci.nsIConsoleAPIStorage);
  const said = [];
  const listen = (e) => {
    const text = [...(e.wrappedJSObject ?? e).arguments].map(String).join(" ");
    if (text.includes("[noraneko]")) said.push(text);
  };
  storage.addLogEventListener(listen, Services.scriptSecurityManager.getSystemPrincipal());
  const { BrowserWindowTracker } = ChromeUtils.importESModule("resource:///modules/BrowserWindowTracker.sys.mjs");
  const w = await BrowserWindowTracker.promiseOpenWindow({ openerWindow: window });
  await w.delayedStartupPromise;
  await new Promise((r) => setTimeout(r, 1500));
  storage.removeLogEventListener(listen);
  w.close();
  const started = said.filter((s) => s.startsWith("[noraneko] init "));
  const failed = said.filter((s) => / failed | Skipping /.test(s));
  if (failed.length) throw new Error(`二枚目の窓で転んだ: ${failed.join(" / ")}`);
  if (!started.some((s) => s.endsWith("desk"))) throw new Error(`見張れていない: ${JSON.stringify(said)}`);
  return JSON.stringify({ started });
})();
