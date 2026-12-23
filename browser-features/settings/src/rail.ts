// SPDX-License-Identifier: MPL-2.0
// 設定と Drops は同じ束から出る二つの頁。レールも一つにして、どちらからでも行き来できる。
//
//   一段目  設定 / Drops(頁)
//   二段目  設定の節(いまの節を塗る)。押すと URL の # が変わり、その節だけが出る
//   三段目  いまの節の中のまとまり。画面に見えているものを、全部塗る。押すとそこへ巻く

import type { RailItem } from "@nora/shared/nora-ui/Rail.tsx";
import { t } from "@nora/shared/nora-ui/i18n/mod.ts";
import { SECTIONS } from "./firefox/groups.ts";

export interface Spot {
  id: string;
  label: string;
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
  /** page が空なら、どの節でもない(機能をさがしているとき)。onGo は節を押したとき、# が同じでも呼ぶ */
  at?: { page: string; ura: boolean; spots: Spot[]; seen: string[]; onGo?: () => void },
): RailItem[] {
  const ids = [...SECTIONS.map((s) => s.id), "more", ...(at?.ura ? ["dev"] : [])];
  const label = (id: string) => (id === "dev" ? t("ura.label") : t(`settings.${id}.title`));
  return [
    {
      id: "settings",
      label: t("settings.title"),
      href: "about:nora:settings",
      current: page === "settings",
      sub: page === "settings" && at
        ? ids.map((id) => ({
          id,
          label: label(id),
          current: at.page === id,
          onClick: go(id, at.onGo),
          // まとまりが二つ以上あるときだけ、三段目を出す
          sub: at.page === id && at.spots.length > 1
            ? at.spots.map((s) => ({ id: s.id, label: s.label, current: at.seen[0] === s.id, seen: at.seen.includes(s.id), onClick: jump(s.id) }))
            : [],
        }))
        : [],
    },
    { id: "drops", label: t("drops.title"), href: "about:nora:drops", current: page === "drops", sub: page === "drops" ? dropsSub : [] },
  ];
}
