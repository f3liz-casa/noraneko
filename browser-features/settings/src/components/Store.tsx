// SPDX-License-Identifier: MPL-2.0
// 一枚の表。**中身を読む前に、まずここ。**
//
// 棚から押すと、いきなり六十四枚の file が出るのは、店として無理がある。人が最初に
// 知りたいのは「何をするものか」「どんな見た目か」「誰が作ったか」で、コードはその
// 次(読みたい人だけ)。だから表と裏に分けた:
//
//   表(ここ)  絵、説明、スクリーンショット、作った人、そして「ねこにいれる」
//   裏         中身を読む(要約 → この drop 自身の字 → 畳んである残り)
//
// ここに出ているものは全部、**落として sha256 を確かめた xpi の中から**読んだもの。
// 外には何も取りに行っていないし、まだ何も実行していない。

import { useState } from "preact/hooks";
import type { DropInspection } from "../lib/privileged.ts";
import { allAttested, dropsApi } from "../lib/privileged.ts";
import { contactHref, contactList } from "../lib/contact.ts";
import { VOCABULARY, shapeOf } from "../lib/shape.ts";
import { Mark, Tile } from "@nora/shared/nora-ui/parts.tsx";
import { t } from "@nora/shared/nora-ui/i18n/mod.ts";

export function Store({ seen, installedVersion, busy, onInstall, onRead, onRemove }: {
  seen: DropInspection;
  installedVersion?: string;
  busy: boolean;
  onInstall: () => void | Promise<unknown>;
  onRead: () => void;
  onRemove?: () => void;
}) {
  const ok = allAttested(seen);
  const s = shapeOf(seen);
  const version = seen.entries[0]?.version ?? "?";
  const have = installedVersion !== undefined;
  const update = have && installedVersion !== version;
  const contacts = contactList(seen.manifest.contact);

  // 押してから入るまでの三段: 確かめる → 何を許すのかを見せる → 許されたら入れる。
  // 途中でやめられるし、やめても何も起きていない
  const [step, setStep] = useState<null | "checking" | "ask">(null);
  const [check, setCheck] = useState<{ ok: boolean; checked: number; bad: string[] } | null>(null);

  const press = async () => {
    setStep("checking");
    setCheck(null);
    // 照合そのものは速い(手元の file を数えるだけ)。速いときは、そのまま次へ ──
    // 見せるために待つのは、待っている振りになる
    try {
      // 見たときから、profile の file が入れ替わっていないか。installDrop が
      // 最初にするのと同じ照合を、入れずに
      const r = dropsApi ? await dropsApi.verifyDrop(seen) : { ok: false, checked: 0, bad: [t("drops.store.noPrivilege")] };
      setCheck(r);
    } catch (e) {
      setCheck({ ok: false, checked: 0, bad: [String((e as Error)?.message ?? e)] });
    }
    setStep("ask");
  };

  return (
    <div class="store">
      <div class="store-head">
        <Tile name={seen.name} icon={seen.icon} size="4.5rem" />
        <div class="store-title">
          <h2>{seen.name}</h2>
          <p class="store-note">{seen.manifest.note}</p>
          <p class="store-meta">
            {ok ? <Mark kind="ok">{t("drops.store.signed")}</Mark> : <Mark kind="caution">{t("drops.store.unsigned")}</Mark>}
            {have && (update
              ? <Mark kind="caution">{t("drops.store.haveOlder", { v: installedVersion ?? "" })}</Mark>
              : <span class="nu-desc">{t("drops.mark.installed")}</span>)}
            <code class="nu-key">{version} · {seen.registry.name} · {seen.uuid}</code>
          </p>
        </div>
      </div>

      <div class="store-actions">
        {step === null && (
          <button class={`nu-btn big ${ok ? "primary" : "caution"}`} disabled={busy} onClick={press}>
            {have ? (update ? t("drops.store.installNew") : t("drops.store.reinstall")) : ok ? t("drops.store.install") : t("drops.store.installUnsigned")}
          </button>
        )}
        {step === "checking" && (
          <button class="nu-btn primary big" disabled>
            <span class="spin" /> {t("drops.store.checking")}
          </button>
        )}
        {step !== "checking" && <button class="nu-btn quiet" disabled={busy} onClick={onRead}>{t("drops.store.read")}</button>}
        {have && onRemove && step === null && <button class="nu-btn quiet" disabled={busy} onClick={onRemove}>{t("drops.remove")}</button>}
      </div>

      {step === "ask" && (
        <div class={`grant ${check?.ok ? "" : "bad"}`}>
          <p class="grant-head">
            {t("drops.grant.ask", { name: seen.name })}
            <span class="grant-sub">
              {check?.ok
                ? <Mark kind="ok">{t("drops.grant.match", { n: check.checked })}</Mark>
                : <Mark kind="caution">{t("drops.grant.mismatch", { files: check?.bad.join(", ") ?? "" })}</Mark>}
            </span>
          </p>
          <dl class="grant-list">
            <dt>{t("drops.facts.where")}</dt>
            <dd>{s.chrome ? t("drops.facts.chrome") : t("drops.facts.page")}</dd>
            <dt>{t("drops.facts.can")}</dt>
            <dd>
              {s.sandboxed
                ? (
                  <ul class="sum-list">
                    {VOCABULARY.map((v) => <li key={v}>{t(`drops.vocab.${v}`)}</li>)}
                    {s.webFrame && <li><b>{t("drops.facts.webFrame")}</b></li>}
                  </ul>
                )
                : <><b>{t("drops.facts.undecided")}</b> — {t("drops.facts.ownJs")} <button class="nu-link" onClick={onRead}>{t("drops.facts.readFirst")}</button></>}
            </dd>
            {s.functions.length > 0 && (<><dt>{t("drops.facts.parent")}</dt><dd>{s.functions.join(", ")}</dd></>)}
            <dt>{t("drops.facts.undo")}</dt>
            <dd>{t("drops.facts.undoText")}</dd>
          </dl>
          <div class="store-actions">
            <button
              class={`nu-btn ${check?.ok && ok ? "primary" : "caution"}`}
              disabled={busy}
              onClick={async () => { await onInstall(); setStep(null); setCheck(null); }}
            >
              {t("drops.grant.yes")}
            </button>
            <button class="nu-btn quiet" disabled={busy} onClick={() => { setStep(null); setCheck(null); }}>{t("drops.grant.no")}</button>
          </div>
        </div>
      )}

      {!ok && <p class="nu-caution">{t("drops.store.unsignedNote")}</p>}

      {seen.shots?.length ? (
        <div class="store-shots">
          {/* xpi の中にあったもの。data: なので、もう手元にある */}
          {seen.shots.map((sh) => <img key={sh.file} src={sh.dataUri} alt={sh.file} />)}
        </div>
      ) : null}

      <dl class="store-facts">
        <dt>{t("drops.facts.where")}</dt>
        <dd>{s.chrome ? t("drops.facts.chrome") : t("drops.facts.page")}</dd>
        <dt>{t("drops.facts.can")}</dt>
        <dd>
          {s.sandboxed
            ? <>{t("drops.facts.sandboxed", { n: s.webFrame ? 8 : 7 })} <button class="nu-link" onClick={onRead}>{t("drops.facts.readList")}</button></>
            : <>{t("drops.facts.ownJsShort")} <button class="nu-link" onClick={onRead}>{t("drops.store.read")}</button></>}
        </dd>
        <dt>{t("drops.facts.reading")}</dt>
        <dd>{t("drops.facts.readingText", { files: s.own.files, lines: s.own.lines })}</dd>
        {contacts.length > 0 && (
          <>
            <dt>{t("drops.facts.author")}</dt>
            <dd>
              {contacts.map((c, i) => {
                const href = contactHref(c);
                return <span key={c}>{i > 0 && " · "}{href ? <a href={href} target="_blank">{c}</a> : c}</span>;
              })}
            </dd>
          </>
        )}
        {seen.manifest.source?.repo && (
          <>
            <dt>source</dt>
            <dd>
              <a href={`${seen.manifest.source.repo}/tree/${seen.manifest.source.commit ?? ""}`} target="_blank">
                {seen.manifest.source.repo} @ {(seen.manifest.source.commit ?? "").slice(0, 10)}
              </a>
            </dd>
          </>
        )}
      </dl>

      <p class="store-foot">{t("drops.store.foot")}</p>
    </div>
  );
}
