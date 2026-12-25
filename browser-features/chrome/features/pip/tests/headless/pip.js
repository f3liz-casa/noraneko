// 動画の小窓に重ねた見た目(docs/decisions/0027)。Firefox の小窓の部品の名前や作りが変わったら、ここで気づく。
// pref full-screen-api.allow-trusted-requests-only false
// 動画は流さない。小窓だけを開いて、Firefox が動画から受け取って付ける印を、代わりに付ける
return (async () => {
  const steps = [];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const check = (name, ok, seen) => {
    if (!ok) throw new Error(`${name}: ${JSON.stringify(seen)}`);
    steps.push(name);
  };
  const PLAYER = "chrome://global/content/pictureinpicture/player.xhtml";
  const PREF = "noraneko.pip.enabled", CAT = "noraneko.newtab.cat";
  const open = async () => {
    const w = Services.ww.openWindow(window, PLAYER, null, "chrome,dialog,resizable,titlebar=no,width=466,height=262", null);
    await new Promise((r) => w.addEventListener("load", r, { once: true }));
    // 動画があるときに Firefox が見せるもの(player.js の init)
    for (const n of w.document.querySelectorAll(".control-item")) n.hidden = false;
    w.document.getElementById("controls").classList.add("playing");
    w.setTimestamp("1:02:22 / 2:12:34");
    w.setScrubberPosition(0.25);
    return w;
  };
  const size = async (w, width, height) => {
    w.resizeTo(width, height);
    for (let i = 0; i < 60 && !(w.innerWidth === width && w.innerHeight === height); i++) await sleep(50);
    if (w.innerWidth !== width) throw new Error(`窓の大きさが変わらない: ${w.innerWidth}x${w.innerHeight}`);
    await new Promise((r) => w.requestAnimationFrame(() => w.requestAnimationFrame(r)));
  };
  const boxes = (w) => [...w.document.querySelectorAll(".control-item:not(#controls-bottom-gradient)")]
    .filter((n) => n.checkVisibility() && n.getBoundingClientRect().width)
    .map((n) => ({ id: n.id, r: n.getBoundingClientRect() }));
  const outside = (w) => boxes(w).filter(({ r }) => r.left < 0 || r.top < 0 || r.right > w.innerWidth || r.bottom > w.innerHeight).map((b) => b.id);
  const touching = (w) => {
    const all = boxes(w), hit = [];
    all.forEach((a, i) => all.slice(i + 1).forEach((b) => {
      if (Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left) > 1 && Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top) > 1) hit.push(`${a.id}×${b.id}`);
    }));
    return hit;
  };

  const w = await open();
  try {
    const get = (id) => w.document.getElementById(id);
    check("着ている", w.document.adoptedStyleSheets.length === 1 && !!get("nora-line"), w.document.adoptedStyleSheets.length);

    // 大きさごと。窓からはみ出さず、重ならず、Firefox が下げていた三つも居る
    const WANT = { 960: 540, 640: 360, 466: 262, 400: 225, 340: 191, 290: 163, 220: 392, 148: 264 };
    for (const [width, height] of Object.entries(WANT)) {
      await size(w, Number(width), height);
      const ids = boxes(w).map((b) => b.id);
      check(`${width}x${height}: 速さ・字幕・全画面がある`, ["playbackRate", "closed-caption", "fullscreen", "audio", "playpause", "close", "unpip"].every((i) => ids.includes(i)), ids);
      check(`${width}x${height}: はみ出さない、重ならない`, !outside(w).length && !touching(w).length, [outside(w), touching(w)]);
      const p = get("playpause").getBoundingClientRect();
      check(`${width}x${height}: 止めるボタンは、まんなか`, Math.abs(p.left + p.width / 2 - w.innerWidth / 2) < 2 && Math.abs(p.top + p.height / 2 - w.innerHeight / 2) < 2, [p.left, p.top]);
      for (const id of ["settings", "playbackRateSettings"]) {
        // 字の幅と高さは、書体と OS で変わる。大きな字でも、窓から出ない
        for (const font of ["", "22px"]) {
          get(id).style.fontSize = font;
          get(id).classList.remove("hide");
          const box = get(id).querySelector(".panel-controls-box").getBoundingClientRect();
          get(id).classList.add("hide");
          check(`${width}x${height}: ${id} の板が窓に入る${font && `(字が ${font})`}`, box.left >= 0 && box.top >= 0 && box.right <= w.innerWidth && box.bottom <= w.innerHeight, [box.left, box.top, box.right, box.bottom]);
        }
        get(id).style.fontSize = "";
      }
    }
    await size(w, 220, 124);
    check("いちばん小さいときも、はみ出さない、重ならない", !outside(w).length && !touching(w).length, [outside(w), touching(w), boxes(w).map((b) => b.id)]);

    // 止めて手を離したあと
    await size(w, 466, 262);
    const controls = get("controls"), line = get("nora-line");
    const opacity = (n) => Number(w.getComputedStyle(n).opacity);
    const settle = () => sleep(400);
    controls.setAttribute("showing", "true");
    await settle();
    check("流れているあいだは、線は出ない", opacity(line) === 0 && opacity(get("playpause")) === 1, [opacity(line), opacity(get("playpause"))]);
    controls.classList.remove("playing");
    await settle();
    const left = boxes(w).filter((b) => opacity(get(b.id)) > 0).map((b) => b.id);
    check("止めたら、絵の上には何も残らない。線だけ", !left.length && opacity(line) === 1, [left, opacity(line)]);
    controls.setAttribute("keying", "true");
    await settle();
    check("キーで触っているあいだは、ボタンが居る", opacity(get("playpause")) === 1 && opacity(line) === 0, [opacity(get("playpause")), opacity(line)]);
    controls.removeAttribute("keying");
    w.setScrubberPosition(0.75);
    check("線は、いまの所まで", line.style.getPropertyValue("--at") === "0.75" && Number(get("scrubber").value) === 0.75, line.style.cssText);
    const cat = line.querySelector(".nora-cat").getBoundingClientRect();
    check("ねこは、止めた所に", Math.abs(cat.left + 20 - 466 * 0.75) < 3, cat.left);
    w.setScrubberPosition(undefined);
    check("長さの無い動画では、線は引かない", line.classList.contains("endless"), line.className);

    // 全画面では、絵のまんなかに置かない。止めても、Firefox のまま、ボタンが下に残る
    w.setScrubberPosition(0.75);
    w.focus();
    await Promise.race([w.document.body.requestFullscreen(), sleep(5000)]);
    for (let i = 0; i < 60 && !w.document.fullscreenElement; i++) await sleep(50);
    check("全画面になる", w.document.fullscreenElement === w.document.body, [w.innerWidth, w.innerHeight]);
    controls.setAttribute("showing", "true");
    await settle();
    const row = get("playpause").getBoundingClientRect();
    check("全画面では、止めるボタンも下の段に", row.top > w.innerHeight - 100 && Math.abs(row.left + row.width / 2 - w.innerWidth / 2) < 4, [row.left, row.top, w.innerWidth, w.innerHeight]);
    check("全画面で止めても、ボタンは居る", opacity(get("playpause")) === 1 && opacity(line) === 0, [opacity(get("playpause")), opacity(line)]);
    check("全画面でも、はみ出さない、重ならない", !outside(w).length && !touching(w).length, [outside(w), touching(w)]);
  } finally {
    w.close();
  }

  // ねこを消した人には、線だけ。切った人には、Firefox のまま
  Services.prefs.setBoolPref(CAT, false);
  const plain = await open();
  check("ねこを消していれば、線だけ", !!plain.document.getElementById("nora-line") && !plain.document.querySelector(".nora-cat"), "");
  plain.close();
  Services.prefs.clearUserPref(CAT);
  Services.prefs.setBoolPref(PREF, false);
  const firefox = await open();
  check("切ったら、Firefox のまま", !firefox.document.adoptedStyleSheets.length && !firefox.document.getElementById("nora-line"), "");
  firefox.close();
  Services.prefs.clearUserPref(PREF);
  return JSON.stringify({ steps });
})();
