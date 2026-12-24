// SPDX-License-Identifier: MPL-2.0
// 設定と Drops は同じ束から出る二つの頁。レールも一つにして、どちらからでも行き来できる。
//
//   一段目  設定(ロビー) / Drops(頁)
//   二段目  設定の章(いまの章を塗る)。押すと URL の # が変わり、その章だけが出る
//   三段目  いまの章の中の一枚ずつ。話題の絵は、その話題の一枚めにだけ。画面に見えているものを、全部塗る。押すとそこへ巻く

import type { RailItem } from "@nora/shared/nora-ui/Rail.tsx";
import { t } from "@nora/shared/nora-ui/i18n/mod.ts";
import { CHAPTERS, type TopicId, TOPICS } from "./chapters.ts";

export interface Spot {
  id: string;
  label: string;
  topic: TopicId;
}

const go = (id: string, then?: () => void) => () => {
  then?.();
  if (location.protocol === "about:" && !location.href.includes("nora:settings")) location.href = `about:nora:settings#${id}`;
  else location.hash = id;
};
const jump = (id: string) => () =>
  document.getElementById(id)?.scrollIntoView({ block: "start", behavior: "smooth" });

export function railFor(
  page: "settings" | "drops",
  dropsSub: RailItem[] = [],
  /** page が空なら、どの章でもない(機能をさがしているとき)。onGo は章を押したとき、# が同じでも呼ぶ */
  at?: { page: string; ura: boolean; spots: Spot[]; seen: string[]; onGo?: () => void },
): RailItem[] {
  const ids = [...CHAPTERS.map((c) => c.id), ...(at?.ura ? ["dev"] : [])];
  const label = (id: string) => (id === "dev" ? t("ura.label") : t(`settings.chapter.${id}.title`));
  return [
    {
      id: "settings",
      label: t("settings.title"),
      ...(page === "settings" ? { onClick: go("", at?.onGo) } : { href: "about:nora:settings" }),
      current: page === "settings",
      sub: page === "settings" && at
        ? ids.map((id) => ({
          id,
          label: label(id),
          current: at.page === id,
          onClick: go(id, at.onGo),
          sub: at.page === id
            ? at.spots.map((s, i, all) => ({
              id: s.id, label: s.label, icon: s.topic === all[i - 1]?.topic ? "" : TOPICS[s.topic], current: at.seen[0] === s.id, seen: at.seen.includes(s.id), onClick: jump(s.id),
            }))
            : [],
        }))
        : [],
    },
    { id: "drops", label: t("drops.title"), href: "about:nora:drops", current: page === "drops", sub: page === "drops" ? dropsSub : [] },
  ];
}
