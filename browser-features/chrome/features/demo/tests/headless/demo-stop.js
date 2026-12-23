// 実演(features/demo)。人が触れば止まって、何も残らない。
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

  const popup = () => document.getElementById("appMenu-popup");
  // 人が触ったら止まる。Esc は止めるためだけに使われる
  const human = {
    Esc() {
      const t = Cc["@mozilla.org/text-input-processor;1"].createInstance(Ci.nsITextInputProcessor);
      t.beginInputTransaction(window, () => true);
      const e = new KeyboardEvent("", { key: "Escape", keyCode: KeyboardEvent.DOM_VK_ESCAPE });
      t.keydown(e);
      t.keyup(e);
    },
    click: () => window.synthesizeMouseEvent("mousedown", 5, 5, { button: 2 }, {}),
    "stop()": () => demo.stop(),
  };
  for (const [name, touch] of Object.entries(human)) {
    p = demo.play({ steps: [{ do: "key", key: "Accel+T" }, { do: "click", to: "#PanelUI-menu-button" }, { do: "wait", ms: 60000 }] });
    await until("途中まで", () => popup().state === "open" && layers().length === 2);
    const began = performance.now();
    touch();
    check(`${name} で止まる`, [await p, performance.now() - began < 1000], ["stopped", true]);
    await until("閉じる", () => popup().state === "closed");
    check(`${name} のあとも何も残らない`, clean(), CLEAN);
  }
  window.synthesizeMouseEvent("mouseup", 5, 5, { button: 2 }, {});

  // 小さな揺れでは止まらない
  p = demo.play({ steps: [{ do: "wait", ms: 400 }] });
  for (const x of [300, 306, 303]) window.synthesizeMouseEvent("mousemove", x, 400, {}, {});
  check("すこし触れただけなら続く", await p, "done");
  p = demo.play({ steps: [{ do: "wait", ms: 5000 }] });
  for (const x of [300, 400]) window.synthesizeMouseEvent("mousemove", x, 400, {}, {});
  check("大きく動かしたら止まる", await p, "stopped");

  // 指す先が無い、台本がおかしい
  const fails = (s) => demo.play(s).then(() => "", (e) => e.message);
  check("見えないものは、何番目かを言って投げる", (await fails({ steps: [{ do: "wait", ms: 0 }, { do: "click", to: "#no-such" }] })).startsWith("2 番目(click)"), true);
  check("おかしな台本は始めない", (await fails({ steps: [{ do: "fly" }] })).startsWith("台本が読めない"), true);
  check("投げたあとも何も残らない", clean(), CLEAN);
  return JSON.stringify({ steps });
})();
