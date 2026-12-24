// SPDX-License-Identifier: MPL-2.0
// 一枚の drop の頁。**中身(コード)を読む前に、まずここ。**
//
// 並べる順は、人が知りたい順(言葉の確かめ、2026-12-24):
//
//   これは       何をするものか(registry の一言を、ふつうの言葉の名前にして)
//   入れると     窓のどこが変わるか(絵)と、この drop が宣言した行(全部)
//   戻すときは   「外す」で、すぐ元どおり
//   どこから     どこが配っていて、それを確かめられたか
//
// 前は「動く場所 / できること / 読むところ / 作った人 / source」の五行が同じ重さで並んでいて、
// 何から読めばいいか分からなかった。開発者の言葉(sha256、xpi、uuid、Rekor)は「中身を読む」と「裏」へ。
//
// 安全の知らせ(署名が無い・合わない、file が合わない、自分の JS で何でもできる、確かめられない印)は、
// 言いかたをやわらかくしても、**意味は弱めない**。ボタンの字も、その知らせに合わせて変わる。
//
// ここに出ているものは全部、落として sha256 を確かめた xpi の中から読んだもの。まだ何も実行していない。

import { useEffect, useState } from "preact/hooks";
import type { DropInspection } from "../lib/privileged.ts";
import { allAttested } from "../lib/privileged.ts";
import { drops } from "../lib/api.ts";
import { contactHref, contactList } from "../lib/contact.ts";
import { VOCABULARY, shapeOf } from "../lib/shape.ts";
import { areasOf, boundOf, linesOf, type Bound } from "../lib/grants.ts";
import { wordsOf } from "../lib/words.ts";
import { WindowMap } from "./WindowMap.tsx";
import { Mark, Tile } from "@nora/shared/nora-ui/parts.tsx";
import { t } from "@nora/shared/nora-ui/i18n/mod.ts";

export function Store({ seen, installedVersion, busy, onInstall, onRead, onRemove, onBack, ask }: {
  seen: DropInspection;
  installedVersion?: string;
  busy: boolean;
  onInstall: () => void | Promise<unknown>;
  onRead: () => void;
  onRemove?: () => void;
  /** 棚へ戻る(確かめられないときは、これがいちばん押しやすいボタン) */
  onBack: () => void;
  /** 「中身を読む」から戻ってきて、そのまま入れる前の確かめへ */
  ask?: boolean;
}) {
  const ok = allAttested(seen);
  const s = shapeOf(seen);
  const lines = linesOf(seen);
  // 天井の約束ができるのは、署名が通ったときだけ(lib/areas.ts の boundOf)
  const bound = boundOf(seen, s.sandboxed);
  const w = wordsOf({ name: seen.name, note: seen.manifest.note, notes: seen.manifest.notes });
  const version = seen.entries[0]?.version ?? "?";
  const have = installedVersion !== undefined;
  const update = have && installedVersion !== version;
  const contacts = contactList(seen.manifest.contact);

  // 押してから入るまで: 落としてある file をもう一度照らす → 変わることをもう一度見せる → 本人が押す。
  // 途中でやめられるし、やめても何も起きていない
  const [step, setStep] = useState<null | "checking" | "ask">(null);
  const [check, setCheck] = useState<{ ok: boolean; checked: number; bad: string[] } | null>(null);

  const press = async () => {
    setStep("checking");
    setCheck(null);
    try {
      // 見たときから、profile の file が入れ替わっていないか。installDrop が最初にするのと同じ照合を、入れずに
      const r = drops ? await drops.verifyDrop(seen) : { ok: false, checked: 0, bad: [t("drops.page.noPrivilege")] };
      setCheck(r);
    } catch (e) {
      setCheck({ ok: false, checked: 0, bad: [String((e as Error)?.message ?? e)] });
    }
    setStep("ask");
  };
  useEffect(() => { if (ask) press(); }, []);

  const label = have
    ? (update ? t("drops.page.installNew") : t("drops.page.reinstall"))
    : ok ? t("drops.page.install") : t("drops.page.installUnchecked");

  return (
    <article class="drop">
      <header class="drop-head">
        <Tile name={seen.name} icon={seen.icon} size="4.5rem" />
        <div class="drop-title">
          <h2>{w.head}</h2>
          {w.rest && <p class="drop-rest">{w.rest}</p>}
          <p class="drop-meta">
            <span class="slug">{seen.name}</span>
            {/* 照らして合わなかったら、署名の「確認ずみ」は出さない(判子はあるのに中身が違う、が一番まぎらわしかった) */}
            {check && !check.ok
              ? <Mark kind="caution">{t("drops.mark.mismatch")}</Mark>
              : ok ? <Mark kind="ok">{t("drops.mark.checked")}</Mark> : <Mark kind="caution">{t("drops.mark.unchecked")}</Mark>}
            {have && (update
              ? <Mark kind="news">{t("drops.page.haveOlder", { v: installedVersion ?? "" })}</Mark>
              : <Mark kind="ok">{t("drops.mark.installed")}</Mark>)}
            {w.other && <span class="nu-desc">{t("drops.word.other")}</span>}
            <code class="nu-key">{version} · {seen.registry.name} · {seen.uuid}</code>
          </p>
        </div>
      </header>

      {/* 確かめられないものは、注意を先に読む。ボタンより上に */}
      {!ok && step !== "ask" && <p class="nu-caution">{t("drops.page.uncheckedNote")}</p>}

      {step === null && (ok
        ? (
          <div class="drop-actions">
            <button class="nu-btn big primary" disabled={busy} onClick={press}>{label}</button>
            {have && onRemove && <button class="nu-btn" disabled={busy} onClick={onRemove}>{t("drops.remove")}</button>}
            <button class="nu-btn quiet" disabled={busy} onClick={onRead}>{t("drops.page.read")}</button>
          </div>
        )
        : (
          // 危ないときほど「入れる」が押しやすかった(読み手役三人とも)。いちばん押しやすいのは、戻るほう
          <div class="drop-actions">
            <button class="nu-btn big primary" disabled={busy} onClick={onBack}>{t("drops.page.back")}</button>
            {have && onRemove && <button class="nu-btn" disabled={busy} onClick={onRemove}>{t("drops.remove")}</button>}
            <button class="nu-btn quiet risky" disabled={busy} onClick={press}>{have ? label : t("drops.page.installUnchecked")}</button>
          </div>
        ))}
      {step === "checking" && (
        <div class="drop-actions"><button class="nu-btn primary big" disabled><span class="spin" /> {t("drops.page.checking")}</button></div>
      )}
      {step === "ask" && (
        <Ask
          title={w.head}
          signed={ok}
          check={check}
          bound={bound}
          lines={lines}
          busy={busy}
          onYes={async () => { await onInstall(); setStep(null); setCheck(null); }}
          onNo={() => { setStep(null); setCheck(null); }}
          onRead={onRead}
        />
      )}

      {seen.shots?.length ? (
        <div class="drop-shots">
          {/* xpi の中にあったもの。data: なので、もう手元にある */}
          {seen.shots.map((sh) => <img key={sh.file} src={sh.dataUri} alt="" />)}
        </div>
      ) : null}

      <section class="act">
        <h3 class="act-k">{t("drops.act.when")}</h3>
        <div class="act-v">
          <div class="when">
            <WindowMap a={areasOf(seen)} sure={bound === "sealed"} />
            <Can lines={lines} bound={bound} webFrame={s.webFrame} onRead={onRead} />
          </div>
        </div>
      </section>

      <section class="act">
        <h3 class="act-k">{t("drops.act.undo")}</h3>
        <div class="act-v">
          {bound === "sealed"
            ? <p>{t("drops.act.undoText")}</p>
            : <><p>{t("drops.act.undoOff")}</p><p class="nu-desc">{t(bound === "open" ? "drops.act.undoOpen" : "drops.act.undoClaimed")}</p></>}
        </div>
      </section>

      <section class="act">
        <h3 class="act-k">{t("drops.act.from")}</h3>
        <div class="act-v">
          <p>
            {ok
              ? t("drops.act.fromChecked", { registry: seen.registry.name, who: seen.registry.name === "f3liz" ? t("drops.act.defaultWho") : "" })
              : t("drops.act.fromUnchecked", { registry: seen.registry.name, who: seen.registry.name === "f3liz" ? t("drops.act.defaultWho") : "" })}
          </p>
          {contacts.length > 0 && (
            <p class="nu-desc">
              {t("drops.act.author")}{" "}
              {contacts.map((c, i) => {
                const href = contactHref(c);
                return <span key={c}>{i > 0 && " · "}{href ? <a href={href} target="_blank">{c}</a> : c}</span>;
              })}
            </p>
          )}
        </div>
      </section>

      <p class="drop-foot">{t(ok ? "drops.page.foot" : "drops.page.footUnsigned")}</p>
    </article>
  );
}

/**
 * 入れると、何ができるようになるか。署名が通って印のある drop は **その drop の行だけ**(天井)。
 * 古い xpi(宣言が無い)は、前と同じく殻の語彙ぜんぶを天井として出す。
 * 署名が確かめられない drop は、行があっても天井とは言わない ── 作った側が書いた行として見せ、
 * 何でもできると思って読む、と言う。
 */
function Can({ lines, bound, webFrame, onRead }: {
  lines: ReturnType<typeof linesOf>;
  bound: Bound;
  webFrame: boolean;
  onRead: () => void;
}) {
  if (bound === "open") {
    return (
      <div class="can">
        <p class="can-head"><b>{t("drops.can.ownJs")}</b></p>
        <p class="nu-desc">{t("drops.can.ownJsRest")}</p>
        <p class="nu-desc"><button class="nu-link" onClick={onRead}>{t("drops.can.readCode")}</button></p>
      </div>
    );
  }
  const list = lines ?? VOCABULARY.map((v) => ({ name: v, text: t(`drops.vocab.${v}`), ja: false }));
  const items = list.length > 0 && (
    <ul class="can-list">
      {list.map((l) => (
        <li key={l.text} class={"strong" in l && l.strong ? "strong" : ""}>
          {l.text}{l.ja && <span class="nu-desc"> {t("drops.word.jaLine")}</span>}
        </li>
      ))}
      {!lines && webFrame && <li>{t("drops.facts.webFrame")}</li>}
    </ul>
  );
  if (bound === "claimed") {
    return (
      <div class="can">
        <p class="can-head"><b>{t("drops.can.claimed")}</b></p>
        <p class="nu-desc">{t("drops.can.claimedRest")}</p>
        <p class="nu-desc"><button class="nu-link" onClick={onRead}>{t("drops.can.readCode")}</button></p>
        {items && <p class="can-sub">{t("drops.can.claimedList")}</p>}
        {items}
      </div>
    );
  }
  return (
    <div class="can">
      <p class="can-head">{lines && lines.length === 0 ? t("drops.can.nothing") : t("drops.can.head")}</p>
      {items}
      <p class="nu-desc">{lines ? t("drops.can.sealed") : t("drops.can.ceiling")}</p>
    </div>
  );
}

/** 入れる前の、もう一度。照らした結果・変わること・戻しかたを一つにまとめて、それから押す */
function Ask({ title, signed, check, bound, lines, busy, onYes, onNo, onRead }: {
  title: string;
  signed: boolean;
  check: { ok: boolean; checked: number; bad: string[] } | null;
  bound: Bound;
  lines: ReturnType<typeof linesOf>;
  busy: boolean;
  onYes: () => void;
  onNo: () => void;
  onRead: () => void;
}) {
  const matched = !!check?.ok;
  // 署名が通り、照らして合った。自分の JS で動くものでも、ここは配る所のレビューを通っている
  const good = matched && signed;
  const yes = !matched ? t("drops.ask.yesMismatch") : !signed ? t("drops.ask.yesUnchecked") : t("drops.ask.yes");
  const bad = !(matched && signed);
  return (
    <div class={`ask ${matched && signed ? "" : "bad"}`} role="group" aria-label={t("drops.ask.title", { name: title })}>
      <p class="ask-head">{bad ? t("drops.ask.titleBad") : t("drops.ask.title", { name: title })}</p>
      {bad && <p class="ask-lead">{t(!matched ? "drops.ask.mismatch" : "drops.page.uncheckedNote")}</p>}
      <dl class="ask-list">
        <dt>{t("drops.ask.checked")}</dt>
        <dd>
          {matched
            ? (signed
              ? <Mark kind="ok">{t("drops.ask.match", { n: check?.checked ?? 0 })}</Mark>
              : <Mark kind="caution">{t("drops.ask.matchUnsigned")}</Mark>)
            : <><Mark kind="caution">{t("drops.mark.mismatch")}</Mark> <span class="ask-files nu-key">{check?.bad.join(", ")}</span></>}
          {!signed && matched === false && <><br /><Mark kind="caution">{t("drops.ask.unsigned")}</Mark></>}
        </dd>
        <dt>{t("drops.ask.changes")}</dt>
        <dd>
          {bound === "sealed"
            ? (lines
              ? (lines.length
                ? <ul class="ask-can">{lines.map((l) => <li key={l.text} class={l.strong ? "strong" : ""}>{l.text}</li>)}</ul>
                : t("drops.can.nothing"))
              : t("drops.can.ceilingShort"))
            : <b>{t(bound === "open" ? "drops.can.ownJs" : "drops.can.claimed")}</b>}
        </dd>
        <dt>{t("drops.act.undo")}</dt>
        <dd>{bound === "sealed" && good ? t("drops.ask.undo") : t("drops.ask.undoOff")}</dd>
      </dl>
      <div class="drop-actions">
        {!good
          ? (
            <>
              <button class="nu-btn primary" disabled={busy} onClick={onNo}>{t("drops.ask.noBad")}</button>
              <button class="nu-btn quiet risky" disabled={busy} onClick={onYes}>{yes}</button>
              <button class="nu-btn quiet" disabled={busy} onClick={onRead}>{t("drops.can.readCode")}</button>
            </>
          )
          : (
            <>
              <button class="nu-btn primary" disabled={busy} onClick={onYes}>{yes}</button>
              <button class="nu-btn quiet" disabled={busy} onClick={onNo}>{t("drops.ask.no")}</button>
            </>
          )}
      </div>
    </div>
  );
}
