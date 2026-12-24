// SPDX-License-Identifier: MPL-2.0
// about:nora:drops ── 「足せるもの」。settings の中の一節だったものを、自分の頁に分けた。
//
// 左に設定と一つのレール(どの棚を見るか)、右に一枚だけ。
//
//   足せるもの      registry が配れるもの(library は連れてこられる側なので並べない)
//   入っている      この profile に入っているもの。棚から消えたものも、外せるように
//   配ってくれる所  どこから配ってもらうか。足す口と uuid で直に見る口は「裏」(作る人の言葉なので)
//
// 押すと、まず **その一枚の頁**(inspectDrop: 落として sha256 を確かめ、xpi を zip として読む。
// JS は動かさない)。頁は「これは → 入れると → 戻すときは → どこから」の順(components/Store.tsx)。
// 中身(コード)は、その奥(components/DropSheet.tsx)。

import { useEffect, useState } from "preact/hooks";
import { resting } from "./lib/privileged.ts";
import type { CatalogItem, DropInspection, DropStartupReport, InstalledDrop } from "./lib/privileged.ts";
import { drops, sample } from "./lib/api.ts";
import { useTask } from "./lib/useTask.ts";
import { wordsOf } from "./lib/words.ts";
import { Registries } from "./components/Registries.tsx";
import { DropSheet } from "./components/DropSheet.tsx";
import { Store } from "./components/Store.tsx";
import { Shelf, newer } from "./components/Shelf.tsx";
import { Mark, Page, Tile } from "@nora/shared/nora-ui/parts.tsx";
import { Rail, type RailItem } from "@nora/shared/nora-ui/Rail.tsx";
import { useUra } from "@nora/shared/nora-ui/ura.ts";
import { t } from "@nora/shared/nora-ui/i18n/mod.ts";
import { railFor } from "./rail.ts";
import { Resting } from "./Resting.tsx";

type Panel = "shelf" | "installed" | "registries";

export function Drops() {
  const [ura] = useUra();
  const [panel, setPanel] = useState<Panel>("shelf");
  const [tick, setTick] = useState(0);
  const [q, setQ] = useState("");
  const [ref, setRef] = useState("");
  const [shelf, setShelf] = useState<CatalogItem[] | null>(null);
  const [failed, setFailed] = useState<{ registry: string; reason: string }[]>([]);
  const [seen, setSeen] = useState<DropInspection | null>(null);
  // 頁(これは・入れると…)→ 奥(中身を読む)。棚から押すと、まず頁
  const [reading, setReading] = useState(false);
  // 奥の「入れる」から戻ってきたら、そのまま入れる前の確かめへ
  const [ask, setAsk] = useState(false);
  const [installed, setInstalled] = useState<Record<string, InstalledDrop>>(drops ? drops.listDrops() : {});
  const task = useTask(
    () => setInstalled(drops ? drops.listDrops() : {}),
    (reason) => t("drops.msg.failed", { reason }),
  );
  const { busy, msg, run } = task;
  // 起動時にどれが動いて、どれが転んだか。console を読まずに済むように行へ出す
  const [startup, setStartup] = useState<DropStartupReport | null>(drops ? drops.getStartupReport() : null);

  // 起動してすぐこの頁を開くと、まだ入れ直している最中のことがある。終わるまで見に行く
  useEffect(() => {
    if (!drops || !startup?.running) return;
    const id = setInterval(() => setStartup(drops!.getStartupReport()), 500);
    return () => clearInterval(id);
  }, [startup?.running]);

  // 棚を引く(registry ごとの /index.json)。一つ転んでも、残りは並べる
  useEffect(() => {
    if (!drops) return;
    let alive = true;
    setShelf(null);
    drops.listCatalog().then(
      (r) => { if (alive) { setShelf(r.items); setFailed(r.failed); } },
      (e) => { if (alive) { setShelf([]); setFailed([{ registry: "?", reason: String(e?.message ?? e) }]); } },
    );
    return () => { alive = false; };
  }, [tick]);

  const nameOf = (i: { name: string; note?: string; notes?: Record<string, string> }) => wordsOf(i).head;
  const inspect = (u: string, registry?: string) =>
    run(async () => { setSeen(null); setReading(false); setAsk(false); setSeen(await drops!.inspectDrop(u, registry)); }, "");
  // 入れたあとも、その一枚のまま。棚に飛ばされると「入ったのか」が見えない ──
  // 頁がそのまま「入っている」に変わって、外すボタンが出る
  const install = (d: DropInspection) =>
    run(async () => { await drops!.installDrop(d); }, t("drops.msg.installed", { name: nameOf({ name: d.name, note: d.manifest.note, notes: d.manifest.notes }) }));
  // 外したら、同じ一枚を **見直す**。外すと落としてあった bytes も一緒に消えるので、
  // 前に見たときの inspection はもう指す先が無い ── そのまま入れると、その file を
  // 探しに行って転ぶ(「見てから入れて」)。見直しておけば、そのまま入れ直せる
  const remove = (u: string, name: string) =>
    run(async () => {
      await drops!.removeDrop(u);
      if (seen && drops!.parseUuid(seen.uuid) === drops!.parseUuid(u)) {
        setSeen(await drops!.inspectDrop(u, seen.registry.name));
      }
    }, t("drops.msg.removed", { name }));

  // xpi へのリンクから来たとき(DropLinks.sys.mts): #drop=<uuid>&registry=<name>。
  // about:nora:settings の古い形も同じ字なので、そのまま受ける
  useEffect(() => {
    const p = new URLSearchParams(location.hash.slice(1));
    const u = p.get("drop")?.trim().toLowerCase();
    if (u && drops) { setRef(u); inspect(u, p.get("registry") || undefined); }
  }, []);

  const all = shelf ?? [];
  const shown = all.filter((i) => !i.lib);
  const libs = all.length - shown.length;
  const needle = q.trim().toLowerCase();
  const hit = shown.filter((i) => {
    if (!needle) return true;
    const w = wordsOf(i);
    return [i.name, w.head, w.rest, i.note].some((s) => s.toLowerCase().includes(needle)) || i.uuid.startsWith(needle);
  });
  const orphans = Object.entries(installed).filter(([u]) => !all.some((i) => i.uuid === u));
  const haveList = all.filter((i) => installed[i.uuid]);
  const updates = haveList.filter((i) => newer(i.version, installed[i.uuid]?.versions?.[0])).length;
  const counts = { shelf: shown.length, installed: haveList.length + orphans.length, updates };
  const note = msg && <p class={task.failed ? "nu-caution" : "nu-msg"} role="status">{msg}</p>;

  // 一枚を開いているあいだは、その頁だけ。戻ると棚に返る
  if (seen) {
    const v = installed[seen.uuid]?.versions?.[0];
    const name = nameOf({ name: seen.name, note: seen.manifest.note, notes: seen.manifest.notes });
    return (
      <Frame panel={panel} setPanel={(p) => { setSeen(null); setPanel(p); }} counts={counts}>
        <p class="crumb">
          <button class="nu-link" onClick={() => { setSeen(null); task.clear(); }}>← {t(`drops.back.${panel}`)}</button>
          {reading && <> · <button class="nu-link" onClick={() => setReading(false)}>{t("drops.back.page", { name })}</button></>}
        </p>
        {note}
        {reading
          ? <DropSheet seen={seen} busy={busy} onInstall={() => { setReading(false); setAsk(true); }} />
          : (
            <Store
              key={`${seen.uuid}:${ask}`}
              seen={seen}
              installedVersion={v}
              busy={busy}
              ask={ask}
              onInstall={() => install(seen)}
              onRead={() => { setAsk(false); setReading(true); }}
              onRemove={v !== undefined ? () => remove(seen.uuid, name) : undefined}
              onBack={() => { setSeen(null); task.clear(); }}
            />
          )}
      </Frame>
    );
  }

  return (
    <Frame panel={panel} setPanel={setPanel} counts={counts}>
      {note}

      {panel === "shelf" && (
        <>
          <p class="lead">{t("drops.shelf.lead")}</p>
          <div class="drop-input">
            <input type="search" value={q} placeholder={t("drops.shelf.search")} aria-label={t("drops.shelf.search")} disabled={!drops}
              onInput={(e) => setQ((e.currentTarget as HTMLInputElement).value)} />
          </div>
          {shelf === null && <p class="nu-msg">{t("drops.shelf.reading")}</p>}
          {failed.map((f) => (
            <div class="nu-caution away" key={f.registry}>
              <p>{t("drops.shelf.failed", { registry: f.registry })}</p>
              <details class="why"><summary>{t("drops.shelf.details")}</summary>{f.reason}</details>
              <button class="nu-btn" onClick={() => setTick(tick + 1)}>{t("drops.shelf.retry")}</button>
            </div>
          ))}
          {shelf !== null && hit.length === 0 && !(failed.length && !q) && (
            <div class="empty">
              <p class="empty-head">{q ? t("drops.shelf.notFound", { q }) : t("drops.shelf.empty")}</p>
              {!q && <p class="nu-desc">{t("drops.shelf.emptyRest")}</p>}
            </div>
          )}
          {hit.length > 0 && <Shelf items={hit} installed={installed} onOpen={(i) => inspect(i.uuid, i.registry)} />}
          {libs > 0 && <p class="nu-desc">{t("drops.shelf.libs", { n: libs })}</p>}
        </>
      )}

      {panel === "installed" && (
        <>
          <p class="lead">{t("drops.installed.lead")}</p>
          <Startup report={startup} />
          {haveList.length === 0 && orphans.length === 0 && (
            <div class="empty">
              <p class="empty-head">{t("drops.installed.none")}</p>
              <p class="nu-desc">{t("drops.installed.noneRest")}</p>
            </div>
          )}
          {(haveList.length > 0 || orphans.length > 0) && (
            <ul class="have-list">
              {haveList.map((i) => {
                const w = wordsOf(i);
                const update = newer(i.version, installed[i.uuid]?.versions?.[0]);
                return (
                  <li class="have-row" key={i.uuid}>
                    <Tile name={i.name} icon={i.icon} />
                    <span class="have-text">
                      <button class="nu-link have-name" onClick={() => inspect(i.uuid, i.registry)}>{w.head}</button>
                      <span class="have-sub">
                        <span class="slug">{i.name}</span>
                        {update && <Mark kind="news">{t("drops.mark.update")}</Mark>}
                        <Woke report={startup} uuid={i.uuid} />
                      </span>
                      <code class="nu-key">{(installed[i.uuid]?.versions ?? []).join(", ")} · {i.registry}</code>
                    </span>
                    <button class="nu-btn quiet" disabled={busy} onClick={() => remove(i.uuid, w.head)}>{t("drops.remove")}</button>
                  </li>
                );
              })}
              {orphans.map(([u, d]) => {
                const w = wordsOf({ name: d.name ?? u, note: d.note ?? "" });
                return (
                  <li class="have-row" key={u}>
                    <Tile name={d.name ?? u} />
                    <span class="have-text">
                      <span class="have-name">{w.head}</span>
                      <span class="have-sub">
                        <span class="slug">{d.name ?? ""}</span>
                        <span class="nu-desc">{t("drops.installed.orphan")}</span>
                        <Woke report={startup} uuid={u} />
                      </span>
                      <code class="nu-key">{u} · {d.ids.join(", ")} @ {(d.versions ?? []).join(", ")} · {d.registry ?? "?"}</code>
                    </span>
                    <button class="nu-btn quiet" disabled={busy} onClick={() => remove(u, w.head)}>{t("drops.remove")}</button>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      {panel === "registries" && (
        <>
          <p class="lead">{t("drops.registries.lead")}</p>
          <Registries ura={ura} onChange={() => setTick(tick + 1)} />
          {ura
            ? (
              <div class="nu-ura-only by-uuid">
                <h2 class="drops-sub">{t("drops.registries.byUuid")}</h2>
                <div class="drop-input">
                  <input key={tick} value={ref} placeholder={t("drops.registries.uuidPlaceholder")}
                    disabled={!drops || busy}
                    onInput={(e) => setRef((e.currentTarget as HTMLInputElement).value.trim())}
                    onKeyDown={(e) => { if (e.key === "Enter" && ref && !busy) inspect(ref); }} />
                  <button class="nu-btn primary" disabled={!drops || busy || !ref} onClick={() => inspect(ref)}>{t("drops.registries.look")}</button>
                </div>
              </div>
            )
            : <p class="nu-desc">{t("drops.registries.more")}</p>}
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
      {" "}<span class="nu-key">{secs(report.ms)}</span>
    </p>
  );
}

/** その drop が、この起動でちゃんと動いたか */
function Woke({ report, uuid }: { report: DropStartupReport | null; uuid: string }) {
  if (!report || resting) return null;
  const e = report.entries[uuid];
  if (!e) return <span class="nu-desc">{report.running ? t("drops.startup.running") : t("drops.startup.thisRun")}</span>;
  if (e.ok) return <span class="nu-desc">{t("drops.startup.wokeOne")} <span class="nu-key">{secs(e.ms)}</span></span>;
  return <Mark kind="caution"><span title={e.error}>{t("drops.startup.fellOne", { error: e.error ?? "" })}</span></Mark>;
}

const secs = (ms: number) => t("drops.seconds", { s: (ms / 1000).toFixed(1) });

/** 設定と同じレールに、足せるもの・入っている・配ってくれる所を下げる */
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
      {sample && <p class="sample-note">{t("drops.sample")}</p>}
      <section class="panel">{children}</section>
    </Page>
  );
}
