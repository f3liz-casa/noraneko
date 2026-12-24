// SPDX-License-Identifier: MPL-2.0
// 三つのサイトで同じ答えだったもの。あるときだけ、章の頭に一枚。決めたか、いまのままと返したら、消える。
// 吹き出しで見のがした人は、ここで見つける。言葉は吹き出しと同じ(docs/decisions/0022)。

import { useEffect, useState } from "preact/hooks";
import { Group, Row } from "@nora/shared/nora-ui/parts.tsx";
import { t } from "@nora/shared/nora-ui/i18n/mod.ts";
import { type Same, sameApi } from "./lib/privileged.ts";

/** 名前を見せるサイトの数 */
const NAMES = 3;

function SameRow({ same, onLeave, onChange }: { same: Same; onLeave: () => void; onChange: () => void }) {
  const [back, setBack] = useState<(() => Promise<void>) | null>(null);
  const names = same.sites.slice(0, NAMES).join(" / ");
  const more = same.sites.length - NAMES;
  const vars = {
    percent: Math.round(same.value * 100),
    now: Math.round(same.now * 100),
    names: more > 0 ? t("settings.same.more", { names, n: more }) : names,
  };
  const say = (what: string) => t(`settings.same.${same.kind}.${what}`, vars);
  const accept = async () => {
    const undo = await sameApi!.everywhere(same);
    setBack(() => undo);
    onChange();
  };
  const undo = async () => {
    await back!();
    onLeave();
    onChange();
  };
  return (
    <Row label={say(back ? "done" : "ask")} desc={back ? undefined : <>{say("seen")}<br />{say("now")}</>}>
      <span class="nf-same-do" role="group">
        {back ? <button type="button" class="nu-btn quiet" onClick={undo}>{t("settings.same.undo")}</button> : (
          <>
            <button type="button" class="nu-btn primary" onClick={accept}>{say("yes")}</button>
            <button type="button" class="nu-btn quiet" onClick={() => { sameApi!.leave(same); onLeave(); }}>{say("no")}</button>
          </>
        )}
      </span>
    </Row>
  );
}

/** onChange は、設定が変わったとき(下に並ぶ Firefox の行に、読み直してもらう) */
export function SameCard({ onChange }: { onChange: () => void }) {
  const [all, setAll] = useState<Same[]>([]);
  useEffect(() => {
    let alive = true;
    sameApi?.lookAll().then((found) => alive && setAll(found));
    return () => { alive = false; };
  }, []);
  if (!all.length) return null;
  return (
    <div data-same>
      <Group title={t("settings.same.title")}>
        {all.map((same) => (
          <SameRow key={same.id} same={same} onChange={onChange} onLeave={() => setAll((old) => old.filter((s) => s.id !== same.id))} />
        ))}
      </Group>
    </div>
  );
}
