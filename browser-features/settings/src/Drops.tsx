// SPDX-License-Identifier: MPL-2.0
// about:nora:drops。settings の中の一節だったものを、自分の頁に分けた。
//
// 形は GNOME Software と同じ絵(nora-ui の Page と Rail。設定と一つのレール): 左に**レール**(どの棚を見るか)、右に**パネル**が
// 一枚だけ。棚は面(二次元)に並び、一つ選ぶとそれ自身のパネルに変わる ── 前は
// 一列の行の下に、見た drop の紙が生えていた。数が増えると、どこを読んでいるのか
// 分からなくなる。
//
//   棚         registry が配れるもの(library は連れてこられる側なので並べない)
//   入っている  この profile に入っているもの。棚から消えたものも、戻せるように
//   registry   どこから配ってもらうか(+ uuid で直に見る)
//
// 押すと、まず **見る**(inspectDrop: 落として sha256 を確かめ、xpi を zip として
// 読む。JS は動かさない)。それから本人が「入れる」。

import { useEffect, useState } from "preact/hooks";
import { dropsApi, resting } from "./lib/privileged.ts";
import type { CatalogItem, DropInspection, DropStartupReport, InstalledDrop } from "./lib/privileged.ts";
import { useTask } from "./lib/useTask.ts";
import { Registries } from "./components/Registries.tsx";
import { DropSheet } from "./components/DropSheet.tsx";
import { Store } from "./components/Store.tsx";
import { Shelf, newer } from "./components/Shelf.tsx";
import { Group, Mark, Page, Tile } from "@nora/shared/nora-ui/parts.tsx";
import { Rail, type RailItem } from "@nora/shared/nora-ui/Rail.tsx";
import { t } from "@nora/shared/nora-ui/i18n/mod.ts";
import { railFor } from "./rail.ts";
import { Resting } from "./Resting.tsx";

type Panel = "shelf" | "installed" | "registries";

export function Drops() {
  const [panel, setPanel] = useState<Panel>("shelf");
  const [tick, setTick] = useState(0);
  const [q, setQ] = useState("");
  const [ref, setRef] = useState("");
  const [shelf, setShelf] = useState<CatalogItem[] | null>(null);
  const [failed, setFailed] = useState<{ registry: string; reason: string }[]>([]);
  const [seen, setSeen] = useState<DropInspection | null>(null);
  // 表(ストアの一枚)→ 裏(中身を読む)。棚から押すと、まず表
  const [reading, setReading] = useState(false);
  const [installed, setInstalled] = useState<Record<string, InstalledDrop>>(dropsApi ? dropsApi.listDrops() : {});
  const { busy, msg, run } = useTask(() => setInstalled(dropsApi ? dropsApi.listDrops() : {}));
  // 起動時にどれが起きて、どれが転んだか。console を読まずに済むように行へ出す
  const [startup, setStartup] = useState<DropStartupReport | null>(dropsApi ? dropsApi.getStartupReport() : null);

  // 起動してすぐこの頁を開くと、まだ入れ直している最中のことがある。終わるまで見に行く
  useEffect(() => {
    if (!dropsApi || !startup?.running) return;
    const t = setInterval(() => setStartup(dropsApi!.getStartupReport()), 500);
    return () => clearInterval(t);
  }, [startup?.running]);

  // 棚を引く(registry ごとの /index.json)。一つ転んでも、残りは並べる
  useEffect(() => {
    if (!dropsApi) return;
    let alive = true;
    dropsApi.listCatalog().then(
      (r) => { if (alive) { setShelf(r.items); setFailed(r.failed); } },
      (e) => { if (alive) { setShelf([]); setFailed([{ registry: "?", reason: String(e?.message ?? e) }]); } },
    );
    return () => { alive = false; };
  }, [tick]);

  const inspect = (u: string, registry?: string) =>
    run(async () => { setSeen(null); setReading(false); setSeen(await dropsApi!.inspectDrop(u, registry)); }, t("drops.msg.seen", { uuid: u }));
  // 入れたあとも、その一枚のまま。棚に飛ばされると「入ったのか」が見えない ──
  // 表がそのまま「入っている」に変わって、戻すボタンが出る
  const install = (d: DropInspection) =>
    run(async () => { await dropsApi!.installDrop(d); }, t("drops.msg.installed", { name: d.name }));
  // 戻したら、同じ一枚を **見直す**。戻すと落としてあった bytes も一緒に消えるので、
  // 前に見たときの inspection はもう指す先が無い ── そのまま入れると、その file を
  // 探しに行って転ぶ(「見てから入れて」)。見直しておけば、そのまま入れ直せる
  const remove = (u: string) =>
    run(async () => {
      await dropsApi!.removeDrop(u);
      if (seen && dropsApi!.parseUuid(seen.uuid) === dropsApi!.parseUuid(u)) {
        setSeen(await dropsApi!.inspectDrop(u, seen.registry.name));
      }
    }, t("drops.msg.removed", { uuid: u }));

  // xpi へのリンクから来たとき(DropLinks.sys.mts): #drop=<uuid>&registry=<name>。
  // about:nora:settings の古い形も同じ字なので、そのまま受ける
  useEffect(() => {
    const p = new URLSearchParams(location.hash.slice(1));
    const u = p.get("drop")?.trim().toLowerCase();
    if (u && dropsApi) { setRef(u); inspect(u, p.get("registry") || undefined); }
  }, []);

  const all = shelf ?? [];
  const shown = all.filter((i) => !i.lib);
  const libs = all.length - shown.length;
  const needle = q.trim().toLowerCase();
  const hit = shown.filter((i) => !needle || i.name.includes(needle) || i.note.toLowerCase().includes(needle) || i.uuid.startsWith(needle));
  const orphans = Object.entries(installed).filter(([u]) => !all.some((i) => i.uuid === u));
  const haveList = all.filter((i) => installed[i.uuid]);
  const updates = haveList.filter((i) => newer(i.version, installed[i.uuid]?.versions?.[0])).length;

  // 一枚を開いているあいだは、そのパネルだけ。表(ストア)と裏(中身)があって、
  // 戻ると棚に返る
  if (seen) {
    const v = installed[seen.uuid]?.versions?.[0];
    return (
      <Frame panel={panel} setPanel={(p) => { setSeen(null); setPanel(p); }} counts={{ shelf: shown.length, installed: haveList.length + orphans.length, updates }}>
        <p class="crumb">
          <button class="nu-link" onClick={() => setSeen(null)}>← {t("drops.back.shelf")}</button>
          {reading && <> · <button class="nu-link" onClick={() => setReading(false)}>{t("drops.back.front")}</button></>}
        </p>
        {msg && <p class="nu-msg">{msg}</p>}
        {reading
          ? <DropSheet seen={seen} busy={busy} onInstall={() => install(seen)} />
          : (
            <Store
              seen={seen}
              installedVersion={v}
              busy={busy}
              onInstall={() => install(seen)}
              onRead={() => setReading(true)}
              onRemove={v !== undefined ? () => remove(seen.uuid) : undefined}
            />
          )}
      </Frame>
    );
  }

  return (
    <Frame panel={panel} setPanel={setPanel} counts={{ shelf: shown.length, installed: haveList.length + orphans.length, updates }}>
      {msg && <p class="nu-msg">{msg}</p>}

      {panel === "shelf" && (
        <>
          <p class="nu-msg">{t("drops.shelf.hint")}</p>
          <div class="drop-input">
            <input value={q} placeholder={t("drops.shelf.search")} disabled={!dropsApi}
              onInput={(e) => setQ((e.currentTarget as HTMLInputElement).value)} />
          </div>
          {shelf === null && <p class="nu-msg">{t("drops.shelf.reading")}</p>}
          {failed.map((f) => <p class="nu-caution" key={f.registry}>{t("drops.shelf.failed", { registry: f.registry, reason: f.reason })}</p>)}
          {shelf !== null && hit.length === 0 && <p class="nu-msg">{q ? t("drops.shelf.notFound") : t("drops.shelf.empty")}</p>}
          {hit.length > 0 && <Shelf items={hit} installed={installed} onOpen={(i) => inspect(i.uuid, i.registry)} />}
          {libs > 0 && <p class="nu-msg">{t("drops.shelf.libs", { n: libs })}</p>}
        </>
      )}

      {panel === "installed" && (
        <>
          <p class="nu-msg">{t("drops.installed.hint")}</p>
          <Startup report={startup} />
          {haveList.length === 0 && orphans.length === 0 && <p class="nu-msg">{t("drops.installed.none")}</p>}
          {haveList.length > 0 && <Shelf items={haveList} installed={installed} onOpen={(i) => inspect(i.uuid, i.registry)} />}
          {orphans.length > 0 && (
            <Group title={t("drops.installed.orphans")}>
              {orphans.map(([u, d]) => (
                <div class="nu-row" key={u}>
                  <span class="nu-text">
                    <span class="nu-label">{d.name ?? u}</span>
                    <span class="nu-desc">{d.note ?? ""}</span>
                    <Woke report={startup} uuid={u} />
                    <code class="nu-key">{u} · {d.ids.join(", ")} @ {(d.versions ?? []).join(", ")} · {d.registry ?? "?"}</code>
                  </span>
                  <button class="nu-btn quiet" disabled={busy} onClick={() => remove(u)}>{t("drops.remove")}</button>
                </div>
              ))}
            </Group>
          )}
          {haveList.length > 0 && (
            <Group title={t("drops.installed.removeTitle")}>
              {haveList.map((i) => (
                <div class="nu-row" key={i.uuid}>
                  <Tile name={i.name} icon={i.icon} />
                  <span class="nu-text">
                    <span class="nu-label">{i.name}</span>
                    <Woke report={startup} uuid={i.uuid} />
                    <code class="nu-key">{(installed[i.uuid]?.versions ?? []).join(", ")} · {i.registry}</code>
                  </span>
                  <button class="nu-btn quiet" disabled={busy} onClick={() => remove(i.uuid)}>{t("drops.remove")}</button>
                </div>
              ))}
            </Group>
          )}
        </>
      )}

      {panel === "registries" && (
        <>
          <p class="nu-msg">{t("drops.registries.hint")}</p>
          <Registries onChange={() => setTick(tick + 1)} />
          <h2 class="drops-sub">{t("drops.registries.byUuid")}</h2>
          <div class="drop-input">
            <input key={tick} value={ref} placeholder={t("drops.registries.uuidPlaceholder")}
              disabled={!dropsApi || busy}
              onInput={(e) => setRef((e.currentTarget as HTMLInputElement).value.trim())}
              onKeyDown={(e) => { if (e.key === "Enter" && ref && !busy) inspect(ref); }} />
            <button class="nu-btn primary" disabled={!dropsApi || busy || !ref} onClick={() => inspect(ref)}>{t("drops.registries.look")}</button>
          </div>
        </>
      )}
    </Frame>
  );
}

/** 起動時の入れ直しを、ひとこと。ここを見れば console を開かなくていい */
function Startup({ report }: { report: DropStartupReport | null }) {
  if (!report) return null;
  if (report.running) return <p class="nu-msg">{t("drops.startup.running")}</p>;

  const all = Object.values(report.entries);
  if (all.length === 0) return null;
  const bad = all.filter((e) => !e.ok);
  return (
    <p class="nu-msg">
      <Mark kind="ok">{t("drops.startup.woke", { n: all.length - bad.length })}</Mark>
      {bad.length > 0 && <> <Mark kind="caution">{t("drops.startup.fell", { n: bad.length })}</Mark></>}
      {" "}({secs(report.ms)})
    </p>
  );
}

/** その drop が、この起動でちゃんと起きたか */
function Woke({ report, uuid }: { report: DropStartupReport | null; uuid: string }) {
  if (!report || resting) return null;
  const e = report.entries[uuid];
  if (!e) return <span class="nu-desc">{report.running ? t("drops.startup.running") : t("drops.startup.thisRun")}</span>;
  if (e.ok) return <Mark kind="ok">{t("drops.startup.wokeOne", { s: secs(e.ms) })}</Mark>;
  return <Mark kind="caution"><span title={e.error}>{t("drops.startup.fellOne", { error: e.error ?? "" })}</span></Mark>;
}

const secs = (ms: number) => t("drops.seconds", { s: (ms / 1000).toFixed(1) });

/** 設定と同じレールに、棚・入っている・registry を下げる */
function Frame({ panel, setPanel, counts, children }: {
  panel: Panel;
  setPanel: (p: Panel) => void;
  counts: { shelf: number; installed: number; updates: number };
  children: preact.ComponentChildren;
}) {
  const sub: RailItem[] = [
    { id: "shelf", label: t("drops.rail.shelf"), n: counts.shelf, current: panel === "shelf", onClick: () => setPanel("shelf") },
    { id: "installed", label: t("drops.rail.installed"), n: counts.installed, badge: counts.updates || undefined, current: panel === "installed", onClick: () => setPanel("installed") },
    { id: "registries", label: t("drops.rail.registries"), current: panel === "registries", onClick: () => setPanel("registries") },
  ];
  return (
    <Page title={t("drops.title")} sub={t("drops.question")} rail={<Rail items={railFor("drops", sub)} />}>
      <Resting />
      <section class="panel">{children}</section>
    </Page>
  );
}
