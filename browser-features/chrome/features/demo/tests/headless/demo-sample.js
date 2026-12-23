// 実演(features/demo)。見本の台本が、専用の窓で終わりまで動いて、何も残らない。
return (async () => {
  const { demo } = window.noraneko;
  const gb = window.gBrowser;
  const steps = [];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const check = (name, got, want) => {
    if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${name}: ${JSON.stringify(got)}(ほしいのは ${JSON.stringify(want)})`);
    steps.push(name);
  };
  const until = async (name, f) => {
    for (let i = 0; i < 200; i++) {
      const v = f();
      if (v) return v;
      await sleep(40);
    }
    throw new Error(`${name}: 8 秒待っても来なかった`);
  };
  const layers = () => [...document.querySelectorAll(".nora-demo-layer")];
  const sheets = document.adoptedStyleSheets.length;
  const clean = () => [layers().length, document.documentElement.hasAttribute("nora-demo"), document.adoptedStyleSheets.length - sheets, gb.tabs.length, document.querySelectorAll("panel[panelopen]").length];
  const CLEAN = [0, false, 0, 1, 0];

  // 見本を、専用の窓で
  const windows = () => [...Services.wm.getEnumerator("navigator:browser")].length;
  const closedBefore = SessionStore.getClosedWindowCount();
  p = demo.play(demo.sample());
  await until("窓が増える", () => windows() === 2);
  check("見本が終わりまで動く", await p, "done");
  check("窓も、閉じた窓の控えも残らない", [windows(), SessionStore.getClosedWindowCount() - closedBefore, clean()], [1, 0, CLEAN]);
  return JSON.stringify({ steps });
})();
