// 実演(features/demo)。「机と続き」の台本が、字幕のとおりに動いて、何も残らない。
return (async () => {
  const { demo } = window.noraneko;
  const gb = window.gBrowser;
  const steps = [];
  const check = (name, got, want) => {
    if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${name}: ${JSON.stringify(got)}(ほしいのは ${JSON.stringify(want)})`);
    steps.push(name);
  };
  const windows = () => [...Services.wm.getEnumerator("navigator:browser")];
  const closedBefore = SessionStore.getClosedWindowCount();
  const mine = gb.selectedTab;
  const script = demo.desk();
  const names = script.tabs.map((t) => t.title);

  // 字幕が替わるたびに、そのとき見えているタブを控える
  const seen = [];
  const playing = demo.play(script);
  let over = false;
  const ending = playing.finally(() => { over = true; });
  while (!over) {
    const w = windows().find((x) => x !== window);
    const caption = w?.document.querySelector(".nora-demo-layer .caption")?.textContent;
    if (caption) {
      if (seen.at(-1)?.caption !== caption) seen.push({ caption });
      Object.assign(seen.at(-1), { tabs: w.gBrowser.visibleTabs.map((t) => t.label), all: w.gBrowser.tabs.length, on: w.gBrowser.selectedTab.label, url: w.gURLBar.value, label: w.document.getElementById("nora-desk-button").getAttribute("label") });
    }
    await new Promise((r) => setTimeout(r, 30));
  }
  check("終わりまで動く", await ending, "done");
  const captions = script.steps.filter((s) => s.do === "caption").map((s) => s.text);
  check("字幕が全部出る", seen.map((s) => s.caption), captions);
  const [two, , kept, , together] = seen;
  check("はじめは、ふたつの用事が並ぶ", two.tabs, names);
  check("アドレスバーに data: を出さない", seen.map((s) => s.url).join(""), "");
  check("旅だけ残り、閉じてはいない", [kept.tabs, kept.all], [names.slice(0, 3), 5]);
  check("ボタンに、しまったタブの枚数が出る", [/\d/.test(two.label), kept.label.match(/\d+/)?.[0]], [false, "2"]);
  check("用事ごと戻り、さっき見ていたタブになる", [together.tabs, together.on], [names, names[3]]);
  check("窓も、閉じた窓の控えも、もとの窓のタブも変わらない", [windows().length, SessionStore.getClosedWindowCount() - closedBefore, gb.tabs.length, gb.selectedTab === mine], [1, 0, 1, true]);

  Services.prefs.setBoolPref("noraneko.demo.menu", true);
  check("menu は、頼んだときだけ", ["nora-demo-play", "nora-demo-desk"].map((id) => document.getElementById(id).hidden), [false, false]);
  Services.prefs.clearUserPref("noraneko.demo.menu");
  check("ふだんは出ない", document.getElementById("nora-demo-desk").hidden, true);
  return JSON.stringify({ steps });
})();
