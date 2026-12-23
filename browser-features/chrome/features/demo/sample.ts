// SPDX-License-Identifier: MPL-2.0
// 見本の台本。Firefox の素の UI だけで動く。頁は開かず、外にも何も送らない。

import { t } from "../../lib/i18n.ts";
import type { Script } from "./ops/script.ts";

export const sample = (): Script => ({
  freshWindow: true,
  steps: [
    { do: "caption", text: t("demo.sample.hello") },
    { do: "wait", ms: 1200 },
    { do: "caption", text: t("demo.sample.tab") },
    { do: "key", key: "Accel+T" },
    { do: "click", to: "#urlbar .urlbar-input-box, #urlbar-input" },
    { do: "type", text: t("demo.sample.words") },
    { do: "wait", ms: 700 },
    { do: "caption", text: t("demo.sample.menu") },
    { do: "click", to: "#PanelUI-menu-button" },
    { do: "until", see: "#appMenu-popup" },
    { do: "move", to: "#appMenu-settings-button" },
    { do: "wait", ms: 700 },
    { do: "key", key: "Escape" },
    { do: "caption", text: t("demo.sample.bye") },
    { do: "wait", ms: 1200 },
  ],
});
