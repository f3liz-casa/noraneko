// SPDX-License-Identifier: MPL-2.0
// 一枚の頭。**読む前に読む量と届く範囲を言う。**
//
// 下には file が数十枚並ぶ(webpanel なら 64 枚・一万行)。人はそれを読めない。
// 読めないものを出して「審査した」と呼ぶのは嘘に近いので、読まなくても確かめられる
// ものを先に、大きく出す:
//
//   どこで動くか    ページか、ブラウザの窓そのものか
//   できること      sandbox の drop なら、**宣言だけで言い切れる**(殻の語彙が天井)
//   読むところ      この drop 自身の字は何行か(残りは殻と build の産物と library)

import type { DropInspection } from "../lib/privileged.ts";
import { allAttested } from "../lib/privileged.ts";
import { VOCABULARY, shapeOf } from "../lib/shape.ts";
import { boundOf, linesOf } from "../lib/grants.ts";
import { t } from "@nora/shared/nora-ui/i18n/mod.ts";

export function Summary({ seen }: { seen: DropInspection }) {
  const s = shapeOf(seen);
  // 宣言した行が読めれば、その drop の行だけ。古い xpi は殻の語彙ぜんぶ(天井)
  const lines = linesOf(seen);
  // 天井の約束は、署名が通ったときだけ。印や形があっても、確かめられなければ「書いてある」と言うだけ
  const bound = boundOf(seen, s.sandboxed);
  return (
    <div class="summary">
      <div class="sum-row">
        <span class="sum-k">{t("drops.sum.where")}</span>
        <span class="sum-v">
          {s.chrome
            ? <><b>{t("drops.sum.chrome")}</b> — {t("drops.sum.chromeRest")}</>
            : <>{t("drops.sum.page")}</>}
          <span class="sum-sub">{s.where.join(" · ") || t("drops.sum.unwritten")}</span>
        </span>
      </div>

      <div class="sum-row">
        <span class="sum-k">{t("drops.sum.can")}</span>
        <span class="sum-v">
          {bound === "claimed" && (
            <>
              <b>{t("drops.sum.claimed")}</b> — {t("drops.sum.claimedRest")}
              {lines && lines.length > 0 && <ul class="sum-list">{lines.map((l) => <li key={l.text}>{l.text}</li>)}</ul>}
            </>
          )}
          {bound === "claimed" ? null : bound === "sealed"
            ? (
              <>
                <b>{lines ? t("drops.sum.declared") : t("drops.sum.allHere")}</b> — {t("drops.sum.allHereRest")}
                <ul class="sum-list">
                  {lines
                    ? lines.map((l) => <li key={l.text}>{l.text}</li>)
                    : VOCABULARY.map((v) => <li key={v}>{t(`drops.vocab.${v}`)}</li>)}
                  {!lines && s.webFrame && <li><b>{t("drops.facts.webFrame")}</b>{t("drops.sum.webFrameRest")}</li>}
                </ul>
                {s.wiring && (
                  <span class="sum-sub">
                    {t("drops.sum.wiring", { path: s.wiring.path, n: s.wiring.text.split("\n").length })}
                  </span>
                )}
              </>
            )
            : (
              <>
                <b>{t("drops.sum.ownJs")}</b> — {t("drops.sum.ownJsRest")}
                {s.functions.length > 0 && <span class="sum-sub">{t("drops.sheet.functions")}: {s.functions.join(", ")}</span>}
              </>
            )}
        </span>
      </div>

      <div class="sum-row">
        <span class="sum-k">{t("drops.facts.reading")}</span>
        <span class="sum-v">
          <b>{t("drops.facts.readingText", { files: s.own.files, lines: s.own.lines })}</b>
          <span class="sum-sub">
            {t(allAttested(seen) ? "drops.sum.rest" : "drops.sum.restUnsigned", { shell: s.shell.lines })}
            {s.shell.copies > 1 && t("drops.sum.copies", { n: s.shell.copies })}
            {" / "}{t("drops.sum.built", { n: s.built.lines })}
            {s.deps > 0 && ` / ${t("drops.sum.deps", { n: s.deps })}`}
          </span>
          {(seen.deps ?? []).length > 0 && (
            <span class="sum-sub">
              {t("drops.sum.depsHead")}{" "}
              {(seen.deps ?? []).map((d, i) => (
                <span key={d.uuid}>{i > 0 && " · "}{d.name} <code class="code">{d.version}</code></span>
              ))}
              {" "}— {t("drops.sum.depsNote")}
            </span>
          )}
        </span>
      </div>
    </div>
  );
}
