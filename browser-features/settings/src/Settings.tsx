// SPDX-License-Identifier: MPL-2.0
// about:nora:settings。問いは一つ:「ねこにどう振る舞ってほしい?」
// system principal で開くので Services と noraneko の module に直接触れる(lib/privileged.ts)。
//
// 並び(firefox/groups.ts の SECTIONS)は、使う人がよく触る順:
//   見た目と読みやすさ / タブとページ / 新しいタブと起動 / さがす / ダウンロード / ことば /
//   プライバシーと安全 / コンテナ / Drops / ほかの Firefox の設定(about:preferences へ)
//
// 一つの節に、noraneko 自身の pref(頭)と Firefox の設定(後ろ)が並ぶ。
// Firefox の設定は写さずに、Firefox 自身の定義と部品をその場で読んで出す(firefox/host.ts)。
// だから Firefox の版が上がっても、中身はそのまま付いてくる。ずれたら裏の「Firefox の設定との差」に出る。
//
// 形と色は nora-ui(docs/decisions/0009)。Firefox の部品の色も nora-ui の値に置き換える(styles.ts の .nf)。

import { useEffect, useState } from "preact/hooks";
import { Group, Mark, Page, Row, Switch } from "@nora/shared/nora-ui/parts.tsx";
import { t } from "@nora/shared/nora-ui/i18n/mod.ts";
import { dropsApi, prefsApi } from "./lib/privileged.ts";
import { DOWNLOAD_PREFS, NEWTAB_PREFS, TAB_PREFS, type BoolPref, useBoolPref } from "./lib/prefs.ts";
import { railFor } from "./rail.ts";
import { SECTIONS, type SectionId } from "./firefox/groups.ts";
import { type FirefoxHost, loadFirefoxSettings, openPrefs } from "./firefox/host.ts";
import { FirefoxGroup } from "./firefox/FirefoxGroup.tsx";

/** 節の頭に置く、noraneko 自身の pref */
const NORA_PREFS: Partial<Record<SectionId, BoolPref[]>> = {
  tabs: TAB_PREFS,
  newtab: NEWTAB_PREFS,
  downloads: DOWNLOAD_PREFS,
};
/** 節の下の一言(あるものだけ) */
const HINTS: Partial<Record<SectionId, string>> = { newtab: "settings.newtab.hint" };

function PrefRow({ p }: { p: BoolPref }) {
  const [value, set] = useBoolPref(p);
  const label = t(`${p.text}.label`);
  return (
    <Row label={label} desc={t(`${p.text}.desc`)} prefKey={p.key} value={value}>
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

function DropsSummary() {
  if (!dropsApi) return <p class="nu-msg">{t("settings.readOnly")}</p>;
  const n = Object.keys(dropsApi.listDrops()).length;
  const report = dropsApi.getStartupReport();
  const fell = Object.values(report.entries).filter((e) => !e.ok).length;
  return (
    <Row
      label={n === 0 ? t("settings.drops.none") : t("settings.drops.count", { n })}
      desc={t("settings.drops.desc")}
    >
      <a class="nu-btn" href="about:nora:drops">{t("settings.drops.open")}</a>
      {fell > 0 && <Mark kind="caution">{t("settings.drops.fell", { n: fell })}</Mark>}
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

export function Settings() {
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
  // #newtab のように節の名前で来たとき、Firefox の分が入って高さが変わったら、もう一度そこへ
  useEffect(() => {
    const at = location.hash.slice(1);
    if (ff && /^[a-z]+$/.test(at)) document.getElementById(at)?.scrollIntoView({ block: "start" });
  }, [ff]);

  return (
    <Page title={t("settings.title")} sub={t("settings.question")} rail={railFor("settings")}>
      {!prefsApi && <p class="nu-caution">{t("settings.readOnly")}</p>}
      {ff === undefined && prefsApi && <p class="nf-wait">{t("settings.ff.loading")}</p>}
      {SECTIONS.map((s) => (
        <Group key={s.id} id={s.id} title={t(`settings.${s.id}.title`)} hint={HINTS[s.id] && t(HINTS[s.id]!)}>
          {(NORA_PREFS[s.id] ?? []).map((p) => <PrefRow key={p.key} p={p} />)}
          {ff && s.groups.map((g) => <FirefoxGroup key={g} host={ff} id={g} />)}
          <MoreLink pane={s.pane} />
        </Group>
      ))}
      <Group id="drops" title={t("settings.drops.title")}>
        <DropsSummary />
      </Group>
      <Group id="more" title={t("settings.more.title")}>
        <Row label={t("settings.more.label")} desc={t("settings.more.desc")}>
          <a class="nu-btn" href="about:preferences" onClick={(e) => { e.preventDefault(); openPrefs(); }}>
            {t("settings.more.open")}
          </a>
        </Row>
      </Group>
      <Group id="drift" ura title={t("settings.drift.title")}>
        <Drift ff={ff} />
      </Group>
      <Group id="check" ura title={t("settings.check.title")}>
        <ReadCheck />
      </Group>
    </Page>
  );
}
