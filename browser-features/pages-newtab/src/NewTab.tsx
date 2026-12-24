// SPDX-License-Identifier: MPL-2.0
// 新しいタブ。問いは一つ:「どこへ行く?」(docs/decisions/0009)
//
// ねこが日向ぼっこする縁側に見立てる:
//   光     地はほぼ無彩色のまま、時刻で色温度だけが少し動く。色は挨拶の横の小さな日の印だけが持つ
//          (伝わるデザイン: 背景は無彩色に近く、ピンクや紫の地は避ける)。壁紙を置いたら止める
//   ねこ   いちばん最近開いた行き先の札の上で、一匹寝ている
//   どちらも設定(about:nora:settings › 新しいタブ)で消せる。pref は actor が渡してくる
//
// 並ぶもの:
//   さがす         既定の検索エンジンで(actor の searchUrl。Google に決め打ちしない)
//   行き先         ピンを打ったものが先、残りはよく見る順。一つの格子(前は「よく見る」と「クイックリンク」の二つ)
//   さっきの続き   閉じたタブ(戻る履歴も読んでいた所もそのまま)と、最近見たものと栞。閉じても、なくならない
//   メモ
//
// 覚えるものは actor が profile の noraneko-newtab.json に置く(about:newtab では localStorage が使えない)。
// 鍵は前のまま(np_links_v1 がピン、np_sections_v1 の topSites が行き先)。localStorage は dev の頁の控え。

import { useEffect, useRef, useState } from "preact/hooks";
import { Tile } from "@nora/shared/nora-ui/parts.tsx";
import { continuing, ms } from "./recent.ts";
import { setWanted, t } from "@nora/shared/nora-ui/i18n/mod.ts";

// ─── 型(NewTabUtils の Activity Stream の形) ───────────────────────────────

export interface TopSite {
  url: string;
  title?: string;
  favicon?: string;
  lastVisitDate?: number;
}

export interface Highlight {
  url: string;
  title?: string;
  favicon?: string;
  date?: number;
  type?: "bookmark" | "history" | string;
}

export interface ClosedTab {
  id: number;
  from: number | null;
  url: string;
  title: string;
  favicon?: string;
  date: number;
}

interface BrowserData {
  closed?: ClosedTab[];
  own?: Record<string, unknown> | null;
  topSites: TopSite[];
  highlights: Highlight[];
  /** 既定の検索エンジンの名前(読めなければ null) */
  engine?: string | null;
  prefs?: { light: boolean; cat: boolean };
  locales?: string[];
}

// ─── 覚えておく場所(前の鍵のまま) ───────────────────────────────────────

const LS_LINKS_KEY = "np_links_v1";
const LS_NOTE_KEY = "np_note_v1";
const LS_BG_KEY = "np_bg_v1";
const LS_BG_RANDOM_KEY = "np_bg_random_v1";
const LS_SECTIONS_KEY = "np_sections_v1";

/** topSites が「行き先」。quickLinks は行き先に入ったので、もう見ない(消さずに残す) */
interface SectionPrefs {
  topSites: boolean;
  highlights: boolean;
  quickLinks: boolean;
  note: boolean;
}
const DEFAULT_SECTIONS: SectionPrefs = { topSites: true, highlights: true, quickLinks: true, note: true };
const SHOWN: { key: keyof SectionPrefs; text: string }[] = [
  { key: "topSites", text: "newtab.sites.title" },
  { key: "highlights", text: "newtab.recent.title" },
  { key: "note", text: "newtab.note.title" },
];

type LinkItem = { title?: string; url: string };

function ls<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}
function lsSet(key: string, value: unknown) {
  window.dispatchEvent(new CustomEvent("noranekoNewtabRemember", { detail: { key, value } }));
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // 覚えられなくても、この頁の中では効く
  }
}

// ─── 小さな道具 ────────────────────────────────────────────────────────────

function hostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function isProbablyUrl(s: string) {
  if (/\s/.test(s)) return false;
  if (/^https?:\/\//i.test(s)) return true;
  return /\.[a-z]{2,}/i.test(s);
}

const sameSite = (a: string, b: string) => hostname(a) === hostname(b);


function relativeTime(ts?: number): string {
  if (!ts) return "";
  const diff = Date.now() - ms(ts);
  if (diff < 60_000) return t("newtab.time.now");
  if (diff < 3_600_000) return t("newtab.time.minutes", { n: Math.floor(diff / 60_000) });
  if (diff < 86_400_000) return t("newtab.time.hours", { n: Math.floor(diff / 3_600_000) });
  return t("newtab.time.days", { n: Math.floor(diff / 86_400_000) });
}

/** 時刻ごとの光。地はほぼ無彩色、色は日の印だけ */
const SKY: { from: number; tint: string; greet: string; bg: string }[] = [
  { from: 0, tint: "fuji", greet: "newtab.greet.late", bg: "light-dark(#eceaee, #1b1c21)" },
  { from: 5, tint: "tamago", greet: "newtab.greet.morning", bg: "light-dark(#f7f3ea, #201f1c)" },
  { from: 11, tint: "sora", greet: "newtab.greet.day", bg: "light-dark(#f3f4f4, #1c1f23)" },
  { from: 16, tint: "momo", greet: "newtab.greet.evening", bg: "light-dark(#f6f1ec, #221f1d)" },
  { from: 20, tint: "fuji", greet: "newtab.greet.night", bg: "light-dark(#ecebef, #1b1c21)" },
];
export const skyAt = (hour: number) => SKY.reduce((cur, s) => (hour >= s.from ? s : cur), SKY[0]);

// ─── 頁 ─────────────────────────────────────────────────────────────────────

export function NewTab() {
  // 時計は分ごと(毎秒は要らない)
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let id = 0;
    const tick = () => setNow(new Date());
    const first = window.setTimeout(() => {
      tick();
      id = window.setInterval(tick, 60_000);
    }, 60_000 - (Date.now() % 60_000));
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);

  // actor からのデータ
  const [data, setData] = useState<BrowserData | null>(null);
  useEffect(() => {
    function onData(e: Event) {
      const d = (e as CustomEvent<BrowserData>).detail;
      if (d?.locales?.length) setWanted(d.locales);
      setData(d);
    }
    window.addEventListener("noranekoNewtabData", onData);
    // 受け口ができたことを actor に言う。先にデータが届いていても、ここでもう一度もらえる
    window.dispatchEvent(new Event("noranekoNewtabRequest"));
    return () => window.removeEventListener("noranekoNewtabData", onData);
  }, []);
  const light = data?.prefs?.light ?? true;
  const cat = data?.prefs?.cat ?? true;

  const [sections, setSections] = useState<SectionPrefs>(() => ({ ...DEFAULT_SECTIONS, ...ls(LS_SECTIONS_KEY, DEFAULT_SECTIONS) }));
  const toggleSection = (key: keyof SectionPrefs) =>
    setSections((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      lsSet(LS_SECTIONS_KEY, next);
      return next;
    });

  // さがす
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  function handleSearch(e: Event) {
    e.preventDefault();
    const v = query.trim();
    if (!v) return;
    if (isProbablyUrl(v)) {
      window.location.href = /^https?:\/\//i.test(v) ? v : "https://" + v;
    } else {
      // 既定のエンジンに任せる(actor が URL を作って開く)。古い JSActor は #225 で消えたので、ほかの道は要らない
      window.dispatchEvent(new CustomEvent("noranekoNewtabSearch", { detail: v }));
    }
  }

  // ピン(前の「クイックリンク」と同じ場所に覚える)
  const [pins, setPins] = useState<LinkItem[]>(() => ls(LS_LINKS_KEY, []));
  const savePins = (next: LinkItem[]) => {
    lsSet(LS_LINKS_KEY, next);
    setPins(next);
  };
  const pin = (s: TopSite) => {
    if (!pins.some((p) => p.url === s.url)) savePins([...pins, { title: s.title, url: s.url }]);
  };
  const unpin = (url: string) => savePins(pins.filter((p) => p.url !== url));

  const [addOpen, setAddOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newUrl, setNewUrl] = useState("");
  const newTitleRef = useRef<HTMLInputElement>(null);
  function openAdd() {
    setNewTitle("");
    setNewUrl("");
    setAddOpen(true);
    setTimeout(() => newTitleRef.current?.focus(), 0);
  }
  function saveLink(e: Event) {
    e.preventDefault();
    let url = newUrl.trim();
    if (!url) return;
    if (!/^https?:\/\//i.test(url)) url = "https://" + url;
    savePins([...pins, { title: newTitle.trim() || undefined, url }]);
    setAddOpen(false);
  }

  // メモ
  const [note, setNote] = useState(() => ls<string>(LS_NOTE_KEY, ""));
  const noteTimer = useRef<number | undefined>(undefined);
  function handleNote(v: string) {
    setNote(v);
    if (noteTimer.current) clearTimeout(noteTimer.current);
    noteTimer.current = window.setTimeout(() => {
      noteTimer.current = undefined;
      lsSet(LS_NOTE_KEY, v.trim());
    }, 500);
  }

  // 壁紙(置いたら、縁側の光は止める。二つ重ねると読めなくなる)
  const [backgrounds, setBackgrounds] = useState<string[]>(() => ls(LS_BG_KEY, []));
  const [bgRandom, setBgRandom] = useState(() => ls<boolean>(LS_BG_RANDOM_KEY, false));
  const [bgUrlsText, setBgUrlsText] = useState("");
  const bgFilesRef = useRef<HTMLInputElement>(null);
  // 開いたときに一枚選ぶ(randomize なら、開くたびに違う一枚)
  const [picked] = useState(() => Math.random());
  const shownBg = backgrounds.length
    ? backgrounds[bgRandom ? Math.floor(picked * backgrounds.length) : 0]
    : null;

  const sky = skyAt(now.getHours());
  // 光も壁紙も、頁の根(html)に置く。根の地は窓いっぱいに広がるので、中身が短くても下まで届く。
  // 光は紙の色(--paper)そのものを替える。札や入力欄の地(--card)は紙から作るので、同じ色の系統にそろう
  useEffect(() => {
    const root = document.documentElement;
    const b = document.body;
    if (shownBg) {
      root.style.removeProperty("--paper");
      root.style.backgroundImage = `url("${shownBg}")`;
      b.classList.add("has-bg");
    } else {
      root.style.backgroundImage = "";
      b.classList.remove("has-bg");
      if (light) root.style.setProperty("--paper", sky.bg);
      else root.style.removeProperty("--paper");
    }
  }, [shownBg, light, sky.bg]);

  function saveBg() {
    const urls = bgUrlsText.split("\n").map((s) => s.trim()).filter(Boolean);
    const final = [...backgrounds.filter((s) => s.startsWith("data:")), ...urls];
    lsSet(LS_BG_KEY, final);
    lsSet(LS_BG_RANDOM_KEY, bgRandom);
    setBackgrounds(final);
  }
  function clearBg() {
    lsSet(LS_BG_KEY, []);
    lsSet(LS_BG_RANDOM_KEY, false);
    setBackgrounds([]);
    setBgRandom(false);
    setBgUrlsText("");
  }
  function removeBg(src: string) {
    const next = backgrounds.filter((s) => s !== src);
    lsSet(LS_BG_KEY, next);
    setBackgrounds(next);
  }
  function handleBgFiles() {
    const files = Array.from(bgFilesRef.current?.files ?? []);
    if (!files.length) return;
    Promise.all(
      files.map((f) => new Promise<string | null>((res) => {
        const r = new FileReader();
        r.onload = () => res(typeof r.result === "string" ? r.result : null);
        r.onerror = () => res(null);
        r.readAsDataURL(f);
      })),
    ).then((results) => {
      const merged = [...backgrounds, ...(results.filter(Boolean) as string[])];
      lsSet(LS_BG_KEY, merged);
      setBackgrounds(merged);
      if (bgFilesRef.current) bgFilesRef.current.value = "";
    });
  }

  // 覚えていたものが届いたら、頁に映す。書いている途中のメモには触らない
  useEffect(() => {
    const own = data?.own;
    if (!own) return;
    if (LS_LINKS_KEY in own) setPins(own[LS_LINKS_KEY] as LinkItem[]);
    if (LS_BG_KEY in own) setBackgrounds(own[LS_BG_KEY] as string[]);
    if (LS_BG_RANDOM_KEY in own) setBgRandom(own[LS_BG_RANDOM_KEY] as boolean);
    if (LS_SECTIONS_KEY in own) setSections({ ...DEFAULT_SECTIONS, ...(own[LS_SECTIONS_KEY] as SectionPrefs) });
    if (LS_NOTE_KEY in own && !noteTimer.current) setNote(own[LS_NOTE_KEY] as string);
  }, [data]);

  // 歯車の板
  const [panelOpen, setPanelOpen] = useState(false);
  const [panelTab, setPanelTab] = useState<"sections" | "wallpaper">("sections");
  function openPanel() {
    setBgUrlsText(backgrounds.filter((s) => !s.startsWith("data:")).join("\n"));
    setPanelOpen(true);
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "l") {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
        return;
      }
      if (e.key === "Escape") {
        if (addOpen) setAddOpen(false);
        else if (panelOpen) setPanelOpen(false);
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [addOpen, panelOpen]);

  // 行き先: ピンが先、残りはよく見る順。合わせて 12
  const tops = data?.topSites ?? [];
  const sites: (TopSite & { pinned: boolean })[] = [
    ...pins.map((p) => {
      const known = tops.find((s) => s.url === p.url);
      return { ...known, url: p.url, title: p.title ?? known?.title, pinned: true };
    }),
    ...tops.filter((s) => !pins.some((p) => p.url === s.url)).map((s) => ({ ...s, pinned: false })),
  ].slice(0, 12);
  // ねこが寝る札: いちばん最近開いたところ(さっきの続きの一つ目、無ければ最後に見た行き先)
  const recent = data?.highlights?.[0]?.url
    ?? [...tops].sort((a, b) => ms(b.lastVisitDate) - ms(a.lastVisitDate))[0]?.url;
  const napAt = cat && recent ? sites.findIndex((s) => sameSite(s.url, recent)) : -1;

  const going = continuing(data?.closed ?? [], data?.highlights ?? []);
  // ふつうに押したら途中から。Ctrl や中ボタンなら、いつものリンクとして新しいタブに
  function restore(e: MouseEvent, tab: { id: number; from: number | null }) {
    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    window.dispatchEvent(new CustomEvent("noranekoNewtabRestore", { detail: tab }));
  }

  const dateText = now.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  const timeText = now.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });

  return (
    <>
      <main class="nt">
        <header class="nt-head">
          <span class={`nt-sun nu-tint-${sky.tint}`} aria-hidden="true" />
          <h1>{t(sky.greet)}</h1>
          <span class="nt-when">{dateText} {timeText}</span>
          <button type="button" class="nu-btn quiet nt-gear" onClick={openPanel} aria-expanded={panelOpen}>
            {t("newtab.panel.open")}
          </button>
        </header>

        <form class="nt-search" onSubmit={handleSearch} autoComplete="off">
          <input
            ref={searchRef}
            type="search"
            inputMode="search"
            placeholder={data?.engine ? t("newtab.search.withEngine", { engine: data.engine }) : t("newtab.search.plain")}
            aria-label={t("newtab.search.plain")}
            autoFocus
            spellcheck={false}
            value={query}
            onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
          />
          <button type="submit" class="nu-btn primary">{t("newtab.search.go")}</button>
        </form>

        {sections.topSites && (
          <section class="nt-sec">
            <div class="nt-sec-head">
              <h2>{t("newtab.sites.title")}</h2>
              <button type="button" class="nu-btn quiet" onClick={openAdd} aria-expanded={addOpen}>{t("newtab.sites.add")}</button>
            </div>
            {addOpen && (
              <form class="nt-add" onSubmit={saveLink}>
                <input ref={newTitleRef} placeholder={t("newtab.sites.name")} value={newTitle}
                  onInput={(e) => setNewTitle((e.target as HTMLInputElement).value)} />
                <input placeholder="https://example.com" value={newUrl}
                  onInput={(e) => setNewUrl((e.target as HTMLInputElement).value)} />
                <button type="submit" class="nu-btn primary">{t("newtab.sites.pin")}</button>
                <button type="button" class="nu-btn quiet" onClick={() => setAddOpen(false)}>{t("newtab.cancel")}</button>
              </form>
            )}
            {!data && pins.length === 0 ? (
              <div class="nt-grid" aria-busy="true">{Array.from({ length: 8 }, (_, i) => <span key={i} class="nt-site nt-skel" />)}</div>
            ) : sites.length === 0 ? (
              <p class="nu-msg">{t("newtab.sites.empty")}</p>
            ) : (
              <div class="nt-grid">
                {sites.map((s, i) => (
                  <div class="nt-site" key={s.url}>
                    {i === napAt && <Cat />}
                    <a href={s.url} class="nt-site-link" aria-label={s.title || hostname(s.url)}>
                      <Tile name={hostname(s.url)} icon={s.favicon} />
                      <span class="nt-site-name">{s.title || hostname(s.url)}</span>
                    </a>
                    {s.pinned && <span class="nt-pinned">{t("newtab.sites.pinned")}</span>}
                    <button type="button" class="nt-pin" onClick={() => (s.pinned ? unpin(s.url) : pin(s))}>
                      {s.pinned ? t("newtab.sites.unpin") : t("newtab.sites.pin")}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {sections.highlights && (
          <section class="nt-sec">
            <div class="nt-sec-head"><h2>{t("newtab.recent.title")}</h2></div>
            {!data ? (
              <p class="nu-msg">{t("newtab.recent.reading")}</p>
            ) : going.length === 0 ? (
              <p class="nu-msg">{t("newtab.recent.empty")}</p>
            ) : (
              <div class="nt-recent">
                {going.map((h) => (
                  <a key={h.url} href={h.url} class="nt-recent-row" onClick={(e) => h.closed && restore(e, h.closed)}>
                    <Tile name={hostname(h.url)} icon={h.favicon} size="1.3rem" />
                    <span class="nt-recent-title">{h.title || hostname(h.url)}</span>
                    <span class="nt-recent-when">
                      {h.closed ? `${t("newtab.recent.closed")} · ` : ""}
                      {h.type === "bookmark" ? `${t("newtab.recent.bookmark")} · ` : ""}{relativeTime(h.date)}
                    </span>
                  </a>
                ))}
              </div>
            )}
          </section>
        )}

        {sections.note && (
          <section class="nt-sec">
            <div class="nt-sec-head"><h2>{t("newtab.note.title")}</h2></div>
            <textarea class="nt-note" rows={3} placeholder={t("newtab.note.placeholder")} value={note}
              onInput={(e) => handleNote((e.target as HTMLTextAreaElement).value)} />
          </section>
        )}

        <footer class="nt-foot">{t("newtab.local")}</footer>
      </main>

      <div class="nt-panel" role="dialog" aria-label={t("newtab.panel.title")} aria-hidden={!panelOpen} data-open={String(panelOpen)}>
        <div class="nt-panel-head">
          <h2>{t("newtab.panel.title")}</h2>
          <button type="button" class="nu-btn quiet" onClick={() => setPanelOpen(false)}>{t("newtab.panel.close")}</button>
        </div>
        <div class="nt-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={panelTab === "sections"} onClick={() => setPanelTab("sections")}>
            {t("newtab.panel.sections")}
          </button>
          <button type="button" role="tab" aria-selected={panelTab === "wallpaper"} onClick={() => setPanelTab("wallpaper")}>
            {t("newtab.panel.wallpaper")}
          </button>
        </div>
        {panelTab === "sections" && (
          <div>
            {SHOWN.map(({ key, text }) => (
              <label key={key} class="nt-check">
                <input type="checkbox" checked={sections[key]} onChange={() => toggleSection(key)} />
                {t(text)}
              </label>
            ))}
            <p class="nu-msg">
              {t("newtab.panel.catAndLight")}{" "}
              <button type="button" class="nu-link" onClick={() => window.dispatchEvent(new Event("noranekoNewtabOpenSettings"))}>
                {t("newtab.panel.toSettings")}
              </button>
            </p>
          </div>
        )}
        {panelTab === "wallpaper" && (
          <div>
            <label class="nt-label" for="nt-bg-files">{t("newtab.wallpaper.upload")}</label>
            <input id="nt-bg-files" ref={bgFilesRef} type="file" accept="image/*" multiple onChange={handleBgFiles} />
            <label class="nt-label" for="nt-bg-urls">{t("newtab.wallpaper.urls")}</label>
            <textarea id="nt-bg-urls" rows={3} placeholder="https://…" value={bgUrlsText}
              onInput={(e) => setBgUrlsText((e.target as HTMLTextAreaElement).value)} />
            <label class="nt-check">
              <input type="checkbox" checked={bgRandom} onChange={(e) => setBgRandom((e.target as HTMLInputElement).checked)} />
              {t("newtab.wallpaper.random")}
            </label>
            <div class="nt-row">
              <button type="button" class="nu-btn primary" onClick={saveBg}>{t("newtab.save")}</button>
              <button type="button" class="nu-btn quiet" onClick={clearBg}>{t("newtab.wallpaper.clear")}</button>
            </div>
            {backgrounds.length > 0 && (
              <div class="nt-thumbs">
                {backgrounds.map((src, idx) => (
                  <div key={idx} class="nt-thumb">
                    <img src={src} alt={t("newtab.wallpaper.nth", { n: idx + 1 })} />
                    <button type="button" class="nu-btn quiet" onClick={() => removeBg(src)}>{t("newtab.wallpaper.remove")}</button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
}

/** 寝ているねこ。札のふちに顔をのせて、しっぽは垂れている(ふちは viewBox の y=26) */
function Cat() {
  return (
    <svg class="nt-cat" viewBox="0 0 64 36" role="img" aria-label={t("newtab.cat")}>
      <path d="M9 23C3 25 3 33 9 34" stroke="currentColor" stroke-width="3.6" fill="none" stroke-linecap="round" />
      <path d="M5 26C5 14 14 8 26 8s21 7 22 18z" fill="currentColor" />
      <g stroke="var(--paper)" stroke-linecap="round" stroke-linejoin="round">
        <path class="nt-cat-face" stroke-width="2" fill="currentColor"
          d="M34.5 19C34.5 13 35 7 36.6 3.4 37 2.6 37.8 2.6 38.4 3.2L43 7.6Q46 7 49 7.6L53.6 3.2C54.2 2.6 55 2.6 55.4 3.4 57 7 57.5 13 57.5 19 57.5 23.5 53 26 46 26S34.5 23.5 34.5 19Z" />
        <path stroke-width="1.5" fill="none" d="M39.6 17.4q2.1 2 4.2 0M48.2 17.4q2.1 2 4.2 0" />
        <path stroke-width="0.6" fill="var(--paper)" d="M45 20.4h2l-1 1.2z" />
      </g>
    </svg>
  );
}
