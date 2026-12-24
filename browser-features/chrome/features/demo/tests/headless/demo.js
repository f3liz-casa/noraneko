// 実演(features/demo)。描かれる、本当に押せる、popup の上にも出る、終われば何も残らない。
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
  const tip = (layer) => {
    const r = layer.querySelector(".cursor").getBoundingClientRect();
    return [Math.round(r.x + 3), Math.round(r.y + 2)];
  };
  const middle = (el) => {
    const r = el.getBoundingClientRect();
    return [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)];
  };
  const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= 2;
  const sheets = document.adoptedStyleSheets.length;
  const clean = () => [layers().length, document.documentElement.hasAttribute("nora-demo"), document.adoptedStyleSheets.length - sheets, gb.tabs.length, document.querySelectorAll("panel[panelopen]").length];
  const CLEAN = [0, false, 0, 1, 0];

  check("ふだんは何も無い", [clean(), document.getElementById("nora-demo-play").hidden], [CLEAN, true]);

  // 本物の button を押すと、本物の panel が開く
  const menu = document.getElementById("PanelUI-menu-button");
  const popup = () => document.getElementById("appMenu-popup");
  let p = demo.play({ steps: [
    { do: "caption", text: "メニュー" },
    { do: "click", to: "#PanelUI-menu-button" },
    { do: "until", see: "#appMenu-popup" },
    { do: "move", to: "#appMenu-settings-button" },
    { do: "wait", ms: 1500 },
  ] });
  await until("動きだす", () => layers().length && !near(tip(layers()[0]), [innerWidth / 2, innerHeight / 2]));
  check("いちばん上に描かれて、触れない", [layers()[0].matches(":popover-open"), getComputedStyle(layers()[0]).pointerEvents], [true, "none"]);
  check("字幕", layers()[0].querySelector(".caption").textContent, "メニュー");
  await until("押したら開く", () => popup()?.state === "open");
  const item = document.getElementById("appMenu-settings-button");
  await until("行に着く", () => near(tip(layers()[0]), middle(item)));
  const inside = layers().find((l) => popup().contains(l));
  check("popup の中の層も、同じ場所を指す", [!!inside, near(tip(inside), middle(item))], [true, true]);
  const [pr, lr] = [popup().getBoundingClientRect(), inside.getBoundingClientRect()];
  check("popup の中の層は、行を隠さず押し広げない", lr.width <= pr.width && lr.height <= pr.height && lr.width > 100, true);
  check("行に本当に載っている", item.matches(":hover"), true);
  check("終わりまで演じた", await p, "done");
  await sleep(300);
  check("終わったら何も残らない", [clean(), popup().state, item.matches(":hover")], [CLEAN, "closed", false]);

  // 打鍵と、あとから top layer に出るアドレスバーの候補
  p = demo.play({ steps: [
    { do: "key", key: "Accel+T" },
    { do: "wait", ms: 300 },
    { do: "click", to: "#urlbar-input" },
    { do: "type", text: "ゆず tea" },
    { do: "wait", ms: 1200 },
  ] });
  await until("打鍵が届く", () => gb.tabs.length === 2);
  await until("字が入る", () => gURLBar.value === "ゆず tea");
  const at = middle(document.getElementById("urlbar-input"));
  layers()[0].style.pointerEvents = "auto"; // 当たり判定で、重なりの順を見る
  await sleep(300);
  check("アドレスバーより上にいる", layers()[0].contains(document.elementFromPoint(...at)), true);
  check("done", await p, "done");
  check("開いたタブも残らない", clean(), CLEAN);

  // 動きを減らす設定なら、滑らずに着く
  Services.prefs.setIntPref("ui.prefersReducedMotion", 1);
  await until("設定が効く", () => matchMedia("(prefers-reduced-motion: reduce)").matches);
  const places = new Set();
  p = demo.play({ steps: [{ do: "move", to: { x: 20, y: 20 } }, { do: "wait", ms: 200 }] });
  for (let live = true; live; await sleep(5)) {
    if (layers().length) places.add(tip(layers()[0]).join());
    live = !(await Promise.race([p, sleep(0).then(() => null)]));
  }
  Services.prefs.clearUserPref("ui.prefersReducedMotion");
  check("動きを減らす", places.size <= 2 && places.has("20,20"), true);

  // 右クリック
  p = demo.play({ steps: [{ do: "click", to: ".tabbrowser-tab", button: 2 }, { do: "wait", ms: 600 }] });
  await until("tab の menu", () => document.getElementById("tabContextMenu").state === "open" && layers().length === 2);
  check("menu も片づく", [await p, await until("閉じる", () => document.getElementById("tabContextMenu").state === "closed")], ["done", true]);
  return JSON.stringify({ steps });
})();
