// 設定の左の列: 画面に見えているまとまりが、全部、ひと続きで塗られる(nora-ui/spy.ts)
return (async () => {
  const steps = [];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const check = (name, ok, seen) => {
    if (!ok) throw new Error(`${name}: ${JSON.stringify(seen)}`);
    steps.push(name);
  };
  const tab = gBrowser.addTab("about:nora:settings#first", { triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal() });
  gBrowser.selectedTab = tab;
  const doc = () => tab.linkedBrowser.contentDocument;
  const rows = () => [...(doc()?.querySelectorAll(".nu-rail-d2 .nu-rail-item") ?? [])];
  for (let i = 0; i < 100 && rows().length < 5; i++) await sleep(100);
  await sleep(1000); // Firefox の設定が入って、高さが落ち着くまで
  const win = doc().defaultView;
  const all = rows();
  const cards = [...doc().querySelectorAll(".nu-group[id]")].filter((c) => c.getBoundingClientRect().height);
  check("行とまとまりが同じ数だけある", all.length === cards.length && all.length >= 5, [all.length, cards.length]);

  const lit = () => all.flatMap((r, i) => (r.hasAttribute("data-seen") ? [i] : []));
  const shown = () => cards.flatMap((c, i) => {
    const { top, bottom } = c.getBoundingClientRect();
    return Math.min(bottom, win.innerHeight) - Math.max(top, 0) >= 28 ? [i] : [];
  });
  const end = win.document.documentElement.scrollHeight - win.innerHeight;
  let most = 0;
  for (const y of [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(end * f))) {
    win.scrollTo({ top: y, behavior: "instant" });
    await sleep(250);
    check(`${y}px: 見えているものと同じ`, JSON.stringify(lit()) === JSON.stringify(shown()) && lit().length > 0, [lit(), shown()]);
    check(`${y}px: 途切れていない`, lit().every((n, i, a) => i === 0 || n === a[i - 1] + 1), lit());
    check(`${y}px: 読み上げの「いまの場所」は先頭の一つ`, all.findIndex((r) => r.hasAttribute("aria-current")) === lit()[0] && all.filter((r) => r.hasAttribute("aria-current")).length === 1, lit());
    most = Math.max(most, lit().length);
  }
  check("二つ以上が一度に塗られる", most >= 2, most);
  check("末尾まで巻くと、最後の行も塗られる", lit().at(-1) === all.length - 1, lit());
  return JSON.stringify({ steps });
})();
