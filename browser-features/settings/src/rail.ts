// SPDX-License-Identifier: MPL-2.0
// 設定と Drops は同じ束から出る二つの頁。レールも一つにして、どちらからでも行き来できる

import type { RailItem } from "@nora/shared/nora-ui/parts.tsx";
import { t } from "@nora/shared/nora-ui/i18n/mod.ts";
import { SECTIONS } from "./firefox/groups.ts";

const jump = (id: string) => () => document.getElementById(id)?.scrollIntoView({ block: "start" });

export function railFor(page: "settings" | "drops", dropsSub: RailItem[] = []): RailItem[] {
  return [
    {
      id: "settings",
      label: t("settings.title"),
      href: "about:nora:settings",
      current: page === "settings",
      sub: page === "settings"
        ? [
          ...SECTIONS.map((s) => ({ id: s.id, label: t(`settings.${s.id}.title`), onClick: jump(s.id) })),
          { id: "drops-sum", label: t("settings.drops.title"), onClick: jump("drops") },
          { id: "more", label: t("settings.more.title"), onClick: jump("more") },
        ]
        : [],
    },
    { id: "drops", label: t("drops.title"), href: "about:nora:drops", current: page === "drops", sub: page === "drops" ? dropsSub : [] },
  ];
}
