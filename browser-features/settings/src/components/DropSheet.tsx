// SPDX-License-Identifier: MPL-2.0
// 一枚の奥 ── **中身(コード)を読むところ**。説明と「入れてみる」は一枚の頁(Store.tsx)にあって、
// ここには読むためのものだけが並ぶ: 署名、要約(どこで動く / できること / 読むところ)、
// この drop 自身の字、そして畳んである残り。
// ここの「入れる」は、そのまま入れずに、頁の「入れる前の、もう一度」へ戻る ── 照らす段を飛ばさない。
// ここに出ているものは全部「読んだだけ」で、まだ何も実行していない

import type { AttestationCheck, DropInspection, InspectedDep, InspectedEntry } from "../lib/privileged.ts";
import { allAttested } from "../lib/privileged.ts";
import { sheetText } from "../lib/sheet.ts";
import { Files } from "./Files.tsx";
import { Summary } from "./Summary.tsx";
import { duplicated } from "../lib/shape.ts";
import { t } from "@nora/shared/nora-ui/i18n/mod.ts";

function Stamp({ a, registry }: { a: AttestationCheck; registry: string }) {
  return (
    <div class={`stamp ${a.ok ? "ok" : "ng"}`}>
      <span class="who">{a.ok ? t("drops.sheet.stampOk", { registry }) : t("drops.sheet.stampNg", { registry })}</span>
      <span class="id">{a.identity}</span>
      {a.rekorUrl && <a href={a.rekorUrl} target="_blank">Rekor</a>}
      {!a.ok && a.reason && <span class="id">{a.reason}</span>}
    </div>
  );
}

/** ok: 署名が通ったか。通らなければ、殻と組んだものも「読まなくていい」とは言わず、畳まない */
function Entry({ e, shell, ok }: { e: InspectedEntry; shell: Set<string>; ok: boolean }) {
  const own = e.sources.filter((s) => !shell.has(s.text));
  const same = e.sources.filter((s) => shell.has(s.text));
  return (
    <div class="entry">
      <span class="name">{e.name} <code class="code">{e.id} @ {e.version}</code></span>
      <span class="fact">{t("drops.sheet.matches")}: {e.matches.join(", ") || t("drops.sheet.none")}</span>
      {e.chrome && <span class="fact">{t("drops.sheet.chrome")}</span>}
      <span class="fact">{t("drops.sheet.permissions")}: {e.permissions.join(", ") || t("drops.sheet.none")}</span>
      <span class="fact">{t("drops.sheet.functions")}: {e.functions.join(", ") || t("drops.sheet.none")}</span>
      <Files title={t("drops.sheet.own")} note={t("drops.sheet.ownNote")}
        files={own.map((s) => ({ path: s.path, text: s.text }))} />
      <Files fold={ok} title={t("drops.sheet.shell")} note={t(ok ? "drops.sheet.shellNote" : "drops.sheet.shellNoteUnsigned")}
        files={same.map((s) => ({ path: s.path, text: s.text }))} />
      <Files fold={ok} title={t("drops.sheet.run")} note={t(ok ? "drops.sheet.runNote" : "drops.sheet.runNoteUnsigned")}
        files={e.files.map((f) => ({ path: f.path, text: f.text }))} />
    </div>
  );
}

/** 使う library drop(std など)。版は manifest に固定されたもの。判と中身はこの drop と同じように読める */
function Dep({ d, registry }: { d: InspectedDep; registry: string }) {
  const ok = d.attestations.every((a) => a.ok);
  return (
    <details class="entry fold">
      {/* 版は、開かなくても見えるところに。正体は sha256 と判のほうだけれど、
          「入っているものと較べる」「壊れたときに言う」には、まずこれが要る */}
      <summary>
        <span class="name">{t("drops.sheet.uses", { name: d.name })}</span>
        <code class="code">{d.version}</code>
        <span class={`mark ${ok ? "ok" : "ng"}`}>{ok ? t("drops.mark.checked") : t("drops.mark.unchecked")}</span>
        <span class="n">{d.manifest.note ?? ""}</span>
      </summary>
      <span class="fact">
        {d.lib && t("drops.sheet.lib")}
        {d.lib && d.wasm && " · "}
        {d.wasm && t("drops.sheet.wasm")}
      </span>
      {d.attestations.map((a, i) => <Stamp key={i} a={a} registry={registry} />)}
      <Files fold title={t("drops.sheet.run")} note={t("drops.sheet.depRunNote")}
        files={d.entries.flatMap((e) => e.files.map((f) => ({ path: `${e.file}/${f.path}`, text: f.text })))} />
    </details>
  );
}

function Caution() {
  return (
    <div class="caution">
      <strong>{t("drops.sheet.cautionHead")}</strong>
      <br />
      {t("drops.sheet.caution")}
    </div>
  );
}

export function DropSheet({ seen, busy, onInstall }: { seen: DropInspection; busy: boolean; onInstall: () => void }) {
  const ok = allAttested(seen);
  // 同じ bytes が二か所以上にあるもの = どの drop にも入っている殻
  const shell = duplicated(seen);
  return (
    <div class="sheet">
      <p class="meta" style={{ margin: "0 0 0.5rem" }}>
        {/* 落とした xpi の中から読んだ絵。ここでは何も取りに行かない */}
        {seen.icon && <img class="icon" src={seen.icon} alt="" />}
        <span class="k">{seen.name}</span> <code class="code">{seen.uuid}</code> <span>· {seen.registry.name}</span></p>
      {seen.attestations.map((a) => <Stamp key={a.who} a={a} registry={seen.registry.name} />)}
      <Summary seen={seen} />
      {seen.entries.map((e) => <Entry key={e.id} e={e} shell={shell} ok={ok} />)}
      {(seen.deps ?? []).map((d) => <Dep key={d.uuid} d={d} registry={seen.registry.name} />)}
      {!ok && <Caution />}
      <div class="actions">
        <button class={`nu-btn ${ok ? "primary" : "caution"}`} disabled={busy} onClick={onInstall}>
          {ok ? t("drops.sheet.install") : t("drops.sheet.installUnchecked")}
        </button>
        <button class="nu-btn quiet" disabled={busy} onClick={() => navigator.clipboard.writeText(sheetText(seen))}>
          {t("drops.sheet.copy")}
        </button>
      </div>
    </div>
  );
}
