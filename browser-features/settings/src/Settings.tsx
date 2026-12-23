// SPDX-License-Identifier: MPL-2.0
// about:nora:settings。問いは一つ:「ねこにどう振る舞ってほしい?」
// system principal で開くので Services と noraneko の module に直接触れる(lib/privileged.ts)。
//
// 一度に見せるのは一つの節だけ(#look・#tabs …、URL の # が節の名前)。全部を一枚に並べると、
// どこに何があるか分からなくなる。節は使う人がよく触る順(firefox/groups.ts の SECTIONS):
//   見た目と読みやすさ / タブとページ / 新しいタブと起動 / さがす / ダウンロード / ことば /
//   プライバシーと安全 / パスワードと自動入力 / コンテナ / ほかの Firefox の設定 / (裏)
// Drops はレールの一段目にある別の頁(about:nora:drops)。古い #drops の入口もそこへ送る。
//
// 節の中は、まとまりごとに一枚ずつ。頭に noraneko 自身の pref、後ろに Firefox の設定。
// 左のレールは「いまの節」を塗り、その下に節の中のまとまりを並べて、読んでいる所に点を打つ。
// Firefox の設定は写さずに、Firefox 自身の定義と部品をその場で読んで出す(firefox/host.ts)。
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
import { DOWNLOAD_PREFS, NEWTAB_PREFS, TAB_PREFS, type BoolPref, useBoolPref } from "./lib/prefs.ts";
import { railFor, type Spot } from "./rail.ts";
import { SECTIONS, type SectionId } from "./firefox/groups.ts";
import { type FirefoxHost, loadFirefoxSettings, openPrefs } from "./firefox/host.ts";
import { FirefoxGroup } from "./firefox/FirefoxGroup.tsx";
import { FindBox, Found } from "./find/Find.tsx";
import { type Feature, gather, type Place } from "./find/features.ts";
import { type Index, indexOf, search, settled } from "./find/match.ts";
import readings from "./find/readings.ja.json";

/** 節の頭に置く、noraneko 自身の pref */
const NORA_PREFS: Partial<Record<SectionId, BoolPref[]>> = {
  tabs: TAB_PREFS,
  newtab: NEWTAB_PREFS,
  downloads: DOWNLOAD_PREFS,
};
/** 節の下の一言(あるものだけ) */
const HINTS: Partial<Record<SectionId, string>> = { newtab: "settings.newtab.hint" };

/** レールに並ぶ節。Firefox の節のあとに、ほかの Firefox の設定、(裏を見るときだけ)裏 */
export type PageId = SectionId | "more" | "dev";
const OWN = "g-own";

/** Firefox の見出しが長すぎる group の、一覧での短い名前(こちらの言葉) */
const SHORT: Record<string, string> = { dataCollection: "settings.group.dataCollection" };
const groupName = (g: string, label: string | null | undefined) => (SHORT[g] ? t(SHORT[g]) : label ?? g);

// 裏を見ているかは、その時の pref を読む(画面の状態より先に # が変わることがある)
function readHash(ura = readUra()): PageId {
  const at = location.hash.slice(1);
  if (at === "drops") location.replace("about:nora:drops");
  const ids: string[] = [...SECTIONS.map((s) => s.id), "more", ...(ura ? ["dev"] : [])];
  return (ids.includes(at) ? at : SECTIONS[0].id) as PageId;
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

function MoreLink({ pane }: { pane: string }) {
  return (
    <a class="nf-more" href={`about:preferences#${pane}`} onClick={(e) => { e.preventDefault(); openPrefs(pane); }}>
      {t("settings.more.inFirefox")}
    </a>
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

/** 一つの節。まとまりごとに一枚 */
function SectionView({ id, ff, labels }: {
  id: SectionId;
  ff: FirefoxHost | null | undefined;
  labels: Record<string, string | null>;
}) {
  const s = SECTIONS.find((x) => x.id === id)!;
  const own = NORA_PREFS[id] ?? [];
  return (
    <>
      {own.length > 0 && (
        <Group id={OWN} title={t("settings.own.title")}>
          {own.map((p) => <PrefRow key={p.key} p={p} />)}
        </Group>
      )}
      {ff === undefined && prefsApi && <p class="nf-wait">{t("settings.ff.loading")}</p>}
      {ff && s.groups.filter((g) => ff.has(g)).map((g) => (
        <section key={g} id={`g-${g}`} class="nu-group nf-card">
          {/* Firefox が見出しを持たない group には、こちらで付ける */}
          {labels[g] === null && <h2 class="nf-cardtitle">{groupName(g, null)}</h2>}
          <FirefoxGroup host={ff} id={g} />
        </section>
      ))}
      <MoreLink pane={s.pane} />
    </>
  );
}

/** 連れていった所を、少しのあいだだけ塗る */
async function show({ ids }: Place) {
  // 節が描かれて、Firefox の部品が高さを持つまで待つ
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
  const [page, setPage] = useState<PageId>(() => readHash());
  // 機能をさがす。q が書いた言葉、finding が「合うもの」を見せているか
  const box = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [finding, setFinding] = useState(false);
  const leave = useCallback(() => { setFinding(false); setQ(""); box.current?.blur(); }, []);
  useEffect(() => {
    const go = () => { setPage(readHash()); setFinding(false); window.scrollTo(0, 0); };
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
  }, []);
  // 裏を閉じたら、裏の節にはいられない
  useEffect(() => { if (page === "dev" && !ura) location.hash = SECTIONS[0].id; }, [ura, page]);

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

  // 節の中のまとまり(レールの三段目)。見出しは Firefox の訳から
  const section = SECTIONS.find((s) => s.id === page);
  const groups = useMemo(() => (section && ff ? section.groups.filter((g) => ff.has(g)) : []), [section, ff]);
  const [labels, setLabels] = useState<Record<string, string | null>>({});
  useEffect(() => {
    if (!ff) return;
    let alive = true;
    Promise.all(groups.map(async (g) => [g, await ff.labelOf(g)] as const))
      .then((xs) => alive && setLabels((old) => ({ ...old, ...Object.fromEntries(xs) })));
    return () => { alive = false; };
  }, [ff, groups]);

  // 探せるものは、欄に来るたびに集め直す(見える条件やメニューは、使ううちに変わる)
  const [index, setIndex] = useState<Index<Feature> | null>(null);
  const collect = useCallback(async () => {
    setIndex(indexOf(await gather(ff, NORA_PREFS, groupName), readings));
  }, [ff]);
  useEffect(() => { if (index || finding) void collect(); }, [collect]);
  const ask = settled(q);
  const asked = finding && ask !== "";
  const hits = useMemo(() => (asked && index && ff !== undefined ? search(index, ask) : null), [asked, index, ask, ff]);
  const pick = ({ place, run }: Feature) => {
    if (!place) return run?.();
    setFinding(false);
    if (location.hash.slice(1) !== place.section) location.hash = place.section;
    // # が変わった知らせで頁の頭に戻ったあとに
    setTimeout(() => void show(place), 50);
  };

  const hasOwn = !!section && (NORA_PREFS[section.id]?.length ?? 0) > 0;
  const spotIds = [...(hasOwn ? [OWN] : []), ...groups.map((g) => `g-${g}`)];
  const seen = useInView(spotIds);
  const spots: Spot[] = spotIds.map((sid) => ({
    id: sid,
    label: sid === OWN ? t("settings.own.title") : groupName(sid.slice(2), labels[sid.slice(2)]),
  }));

  const title = page === "dev" ? t("ura.label") : t(`settings.${page}.title`);
  const hint = section && HINTS[section.id] ? t(HINTS[section.id]!) : undefined;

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
      {/* 探しているあいだも、開いていた節はそのまま裏に置いておく(Firefox の部品を作り直さない) */}
      <div hidden={asked}>
        <h2 class="nf-title">{title}</h2>
        {hint && <p class="nf-hint">{hint}</p>}
        {section && <SectionView key={section.id} id={section.id} ff={ff} labels={labels} />}
        {page === "more" && (
          <Group id="more" title={t("settings.more.title")}>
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
