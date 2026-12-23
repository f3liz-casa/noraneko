// SPDX-License-Identifier: MPL-2.0
// about:nora:settings。問いは一つ:「ねこにどう振る舞ってほしい?」
// system principal で開くので Services と noraneko の module に直接触れる(lib/privileged.ts)。
//
//   タブ / ダウンロード / 新しいタブ   使う人が変えたいもの。表に並ぶ
//   Drops                いくつ入っているか、起動時に転んだものがあるか。詳しくは about:nora:drops
//   裏                   特権の確認(「裏を見る」を押したときだけ)。
//                        内蔵の actor の二者択一の pref は #227 で仕組みごと消えるので、ここには置かない
//
// 形と色は nora-ui(docs/decisions/0009)。

import { Group, Mark, Page, Row, Switch } from "@nora/shared/nora-ui/parts.tsx";
import { t } from "@nora/shared/nora-ui/i18n/mod.ts";
import { dropsApi, prefsApi } from "./lib/privileged.ts";
import { DOWNLOAD_PREFS, NEWTAB_PREFS, TAB_PREFS, type BoolPref, useBoolPref } from "./lib/prefs.ts";
import { railFor } from "./rail.ts";

function PrefRow({ p }: { p: BoolPref }) {
  const [value, set] = useBoolPref(p);
  const label = t(`${p.text}.label`);
  return (
    <Row label={label} desc={t(`${p.text}.desc`)} prefKey={p.key} value={value}>
      <Switch checked={value} onChange={set} disabled={!prefsApi} label={label} />
    </Row>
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

export function Settings() {
  return (
    <Page title={t("settings.title")} sub={t("settings.question")} rail={railFor("settings")}>
      {!prefsApi && <p class="nu-caution">{t("settings.readOnly")}</p>}
      <Group id="tabs" title={t("settings.tabs.title")}>
        {TAB_PREFS.map((p) => <PrefRow key={p.key} p={p} />)}
      </Group>
      <Group id="downloads" title={t("settings.downloads.title")}>
        {DOWNLOAD_PREFS.map((p) => <PrefRow key={p.key} p={p} />)}
      </Group>
      <Group id="newtab" title={t("settings.newtab.title")} hint={t("settings.newtab.hint")}>
        {NEWTAB_PREFS.map((p) => <PrefRow key={p.key} p={p} />)}
      </Group>
      <Group id="drops" title={t("settings.drops.title")}>
        <DropsSummary />
      </Group>
      <Group id="check" ura title={t("settings.check.title")}>
        <ReadCheck />
      </Group>
    </Page>
  );
}
