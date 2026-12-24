// SPDX-License-Identifier: MPL-2.0
// about:nora:settings。問いは一つ:「ねこにどう振る舞ってほしい?」
// system principal で開くので Services と noraneko の module に直接触れる(lib/privileged.ts)。
//
// 一度に見せるのは一つの章だけ(#first・#often …、URL の # が章か一枚の名前)。
// 章は「いつ触るか」で四つ(chapters.ts、docs/decisions/0022):
//   はじめに決める / ときどき変える / こんなこともできる / 奥のほう / (裏)
// 名前なしで開いたら、前に見ていた章から。初めてなら「はじめに決める」。
// Drops はレールの一段目にある別の頁(about:nora:drops)。古い #drops の入口もそこへ送る。
//
// 章の中は、一枚ずつ。Firefox の設定は写さずに、Firefox 自身の定義と部品をその場で読んで出す(firefox/host.ts)。
// 左のレールは「いまの章」を塗り、その下に一枚ずつを並べて、画面に見えているものを塗る。
// 一覧の上で、機能をさがせる(find/)。書いているあいだだけ、右が「合うもの」に替わる。
//
// 形と色は nora-ui(docs/decisions/0009)。Firefox の部品の色も nora-ui の値に置き換える(styles.ts の .nf)。

import { useCallback, useEffect, useMemo, useRef, useState } from "preact/hooks";
import { Group, Mark, Page, Row, Switch } from "@nora/shared/nora-ui/parts.tsx";
import { Rail } from "@nora/shared/nora-ui/Rail.tsx";
import { t } from "@nora/shared/nora-ui/i18n/mod.ts";
import { readUra, useUra } from "@nora/shared/nora-ui/ura.ts";
import { useInView } from "@nora/shared/nora-ui/spy.ts";
import { prefsApi } from "./lib/privileged.ts";
import { Resting } from "./Resting.tsx";
import { type BoolPref, lastChapter, ownPref, rememberChapter, useBoolPref } from "./lib/prefs.ts";
import { railFor, type Spot } from "./rail.ts";
import { type Card, cardId, chapterOf, type ChapterId, CHAPTERS, MOVED } from "./chapters.ts";
import { SameCard } from "./SameCard.tsx";
import { type FirefoxHost, loadFirefoxSettings, openPrefs } from "./firefox/host.ts";
import { FirefoxGroup } from "./firefox/FirefoxGroup.tsx";
import { FindBox, Found } from "./find/Find.tsx";
import { type Feature, gather } from "./find/features.ts";
import { type Index, indexOf, search, settled } from "./find/match.ts";
import readings from "./find/readings.ja.json";

/** レールに並ぶ章と、(裏を見るときだけ)裏 */
export type PageId = ChapterId | "dev";

/** Firefox の見出しが長すぎる group の、一覧での短い名前(こちらの言葉) */
const SHORT: Record<string, string> = { dataCollection: "settings.group.dataCollection" };
/** 一枚の名前。題を付けたものはこちらの言葉、ほかは Firefox の見出し */
const cardName = async (c: Card, ff: FirefoxHost | null | undefined): Promise<string> =>
  c.titled ? t(`settings.card.${c.id}`) : SHORT[c.id] ? t(SHORT[c.id]) : (await ff?.labelOf(c.id)) ?? c.id;

const isPage = (id: string, ura: boolean): id is PageId => CHAPTERS.some((c) => c.id === id) || (ura && id === "dev");

/** URL の # から、章と、行き先の一枚(あれば)。裏を見ているかは、その時の pref を読む(画面の状態より先に # が変わることがある) */
function readHash(ura = readUra()): { page: PageId; card?: string } {
  const at = location.hash.slice(1);
  if (at === "drops") location.replace("about:nora:drops");
  const id = MOVED[at] ?? at;
  if (isPage(id, ura)) return { page: id };
  const chapter = chapterOf(id);
  if (chapter) return { page: chapter.id, card: id };
  const last = lastChapter();
  return { page: isPage(last, ura) ? last : CHAPTERS[0].id };
}

function PrefRow({ p }: { p: BoolPref }) {
  const [value, set] = useBoolPref(p);
  const label = t(`${p.text}.label`);
  return (
    <Row id={p.key} label={label} desc={t(`${p.text}.desc`)} prefKey={p.key} value={value}>
      <Switch checked={value} onChange={set} disabled={!prefsApi} label={label} />
    </Row>
  );
}

function ReadCheck() {
  const v = prefsApi ? String(prefsApi.getBoolPref("browser.newtabpage.enabled", false)) : "n/a";
  return (
    <Row label={prefsApi ? t("settings.check.privileged") : t("settings.check.readOnly")} desc={t("settings.check.desc")}>
      <code class="nu-key">browser.newtabpage.enabled = {v}</code>
    </Row>
  );
}

/** 裏: Firefox の設定との差。上流で増えた・消えた group が、ここに名前で出る */
function Drift({ ff }: { ff: FirefoxHost | null | undefined }) {
  if (ff === undefined) return <p class="nf-wait">{t("settings.ff.loading")}</p>;
  if (ff === null) return <p class="nu-msg">{t("settings.check.readOnly")}</p>;
  const r = ff.report;
  const list = (key: string, items: string[]) => (
    <Row label={t(`settings.drift.${key}`, { n: items.length })} desc={t(`settings.drift.${key}Desc`)}>
      {items.length > 0 && <ul class="nf-list">{items.map((x) => <li key={x}><code>{x}</code></li>)}</ul>}
    </Row>
  );
  return (
    <>
      <Row label={r.followed ? t("settings.drift.followed") : t("settings.drift.fallback")} desc={t("settings.drift.followedDesc")}>
        {r.followed ? <Mark kind="ok">✓</Mark> : <Mark kind="caution">!</Mark>}
      </Row>
      {list("loaded", r.loaded)}
      <Row label={t("settings.drift.failed", { n: r.failed.length })} desc={t("settings.drift.failedDesc")}>
        {r.failed.length > 0 && (
          <ul class="nf-list">{r.failed.map((f) => <li key={f.module}><code>{f.module}</code>: {f.reason}</li>)}</ul>
        )}
      </Row>
      {list("unplaced", r.unplaced)}
      {list("missing", r.missing)}
      {list("inProgress", r.inProgress)}
    </>
  );
}

/** 一枚。題を付けたものは noraneko の見出し、ほかは Firefox の group が自分の見出しを持つ */
function CardView({ card, ff, name }: { card: Card; ff: FirefoxHost | null | undefined; name: string | undefined }) {
  const parts = card.parts.filter((p) => "own" in p || ff?.has(p.group));
  if (!parts.length) return null;
  return (
    <section id={cardId(card.id)} class="nu-group nf-card">
      {card.titled && <h2 class="nf-cardtitle">{name}</h2>}
      {card.id === "newtab" && <p class="nu-hint">{t("settings.newtab.hint")}</p>}
      {parts.map((p) =>
        "own" in p
          ? <PrefRow key={p.own} p={ownPref(p.own)} />
          : ff && <FirefoxGroup key={`${p.group}.${p.rows ?? ""}`} host={ff} part={p} bare={card.titled} />
      )}
    </section>
  );
}

/** 連れていった所を、少しのあいだだけ塗る */
async function show(ids: string[]) {
  // 章が描かれて、Firefox の部品が高さを持つまで待つ
  for (let i = 0; i < 40; i++) {
    const found = ids.map((id) => document.getElementById(id)).filter((el) => el?.getBoundingClientRect().height);
    // 行が先。二秒待っても無ければ、その一枚へ
    const el = found[0]?.id === ids[0] || i === 39 ? found[0] : null;
    if (el) {
      el.scrollIntoView({ block: el.classList.contains("nu-group") ? "start" : "center" });
      el.toggleAttribute("data-found", true);
      setTimeout(() => el.removeAttribute("data-found"), 2400);
      return;
    }
    await new Promise((r) => setTimeout(r, 50));
  }
}

export function Settings() {
  const [ura] = useUra();
  const [page, setPage] = useState<PageId>(() => readHash().page);
  // 機能をさがす。q が書いた言葉、finding が「合うもの」を見せているか
  const box = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [finding, setFinding] = useState(false);
  const leave = useCallback(() => { setFinding(false); setQ(""); box.current?.blur(); }, []);
  useEffect(() => {
    const go = () => {
      const { page, card } = readHash();
      setPage(page);
      setFinding(false);
      window.scrollTo(0, 0);
      if (card) void show([cardId(card)]);
      else if (page !== "dev") rememberChapter(page);
    };
    // 一枚の名前で開いたときは、そこまで行く
    const { card } = readHash();
    if (card) void show([cardId(card)]);
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
  }, []);
  // 裏を閉じたら、裏にはいられない
  useEffect(() => { if (page === "dev" && !ura) location.hash = CHAPTERS[0].id; }, [ura, page]);

  // Firefox の設定は、noraneko の分を先に出してから読む(読むあいだも頁は使える)
  const [ff, setFf] = useState<FirefoxHost | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    loadFirefoxSettings()
      .then((h) => alive && setFf(h))
      .catch((e) => {
        console.error("[noraneko settings] Firefox の設定を読めなかった", e);
        if (alive) setFf(null);
      });
    return () => { alive = false; };
  }, []);

  const chapter = CHAPTERS.find((c) => c.id === page);
  const cards = chapter?.cards ?? [];
  const [names, setNames] = useState<Record<string, string>>({});
  useEffect(() => {
    let alive = true;
    Promise.all(cards.map(async (c) => [c.id, await cardName(c, ff)] as const))
      .then((xs) => alive && setNames((old) => ({ ...old, ...Object.fromEntries(xs) })));
    return () => { alive = false; };
  }, [ff, chapter]);

  // 探せるものは、欄に来るたびに集め直す(見える条件やメニューは、使ううちに変わる)
  const [index, setIndex] = useState<Index<Feature> | null>(null);
  const collect = useCallback(async () => {
    setIndex(indexOf(await gather(ff, (c) => cardName(c, ff)), readings));
  }, [ff]);
  useEffect(() => { if (index || finding) void collect(); }, [collect]);
  const ask = settled(q);
  const asked = finding && ask !== "";
  const hits = useMemo(() => (asked && index && ff !== undefined ? search(index, ask) : null), [asked, index, ask, ff]);
  const pick = ({ place, run }: Feature) => {
    if (!place) return run?.();
    setFinding(false);
    if (location.hash.slice(1) !== place.chapter) location.hash = place.chapter;
    // # が変わった知らせで頁の頭に戻ったあとに
    setTimeout(() => void show(place.ids), 50);
  };

  // 中身が隠れている一枚は、一覧にも並べない(押しても、どこにも着かないので)
  const { there, seen } = useInView(cards.map((c) => cardId(c.id)));
  const spots: Spot[] = cards.map((c) => ({ id: cardId(c.id), label: names[c.id] ?? "" })).filter((s) => there.includes(s.id));

  return (
    <Page
      title={t("settings.title")}
      sub={t("settings.question")}
      rail={
        <Rail
          items={railFor("settings", [], { page: asked ? "" : page, ura, spots, seen, onGo: () => setFinding(false) })}
          head={
            <FindBox
              box={box}
              value={q}
              onInput={(v) => { setQ(v); setFinding(true); }}
              onFocus={() => { setFinding(true); void collect(); }}
              onOpenFirst={() => { if (hits?.[0]) pick(hits[0].doc); }}
              onLeave={leave}
            />
          }
        />
      }
    >
      {!prefsApi && <p class="nu-caution">{t("settings.readOnly")}</p>}
      <Resting />
      {asked && <Found query={ask} hits={hits} onPick={pick} onLeave={() => box.current?.focus()} />}
      {/* 探しているあいだも、開いていた章はそのまま裏に置いておく(Firefox の部品を作り直さない) */}
      <div hidden={asked}>
        <h2 class="nf-title">{page === "dev" ? t("ura.label") : t(`settings.chapter.${page}.title`)}</h2>
        {chapter && <p class="nf-hint">{t(`settings.chapter.${page}.hint`)}</p>}
        {chapter && <SameCard onChange={() => ff?.refresh("defaultZoom")} />}
        {cards.map((c) => <CardView key={c.id} card={c} ff={ff} name={names[c.id]} />)}
        {chapter && ff === undefined && prefsApi && <p class="nf-wait">{t("settings.ff.loading")}</p>}
        {page === "deep" && (
          <Group title={t("settings.more.title")}>
            <Row label={t("settings.more.label")} desc={t("settings.more.desc")}>
              <a class="nu-btn" href="about:preferences" onClick={(e) => { e.preventDefault(); openPrefs(); }}>
                {t("settings.more.open")}
              </a>
            </Row>
          </Group>
        )}
        {page === "dev" && (
          <>
            <Group id="drift" title={t("settings.drift.title")}>
              <Drift ff={ff} />
            </Group>
            <Group id="check" title={t("settings.check.title")}>
              <ReadCheck />
            </Group>
          </>
        )}
      </div>
    </Page>
  );
}
