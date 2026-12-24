// SPDX-License-Identifier: MPL-2.0
// 「机と続き」(features/desk)の台本。頁はここで作った紙だけ。外には何も送らない。

import { t } from "../../lib/i18n.ts";
import type { Script } from "./ops/script.ts";

export const desk = (): Script => ({
  freshWindow: true,
  tabs: [
    { title: t("demo.desk.trip") },
    { title: t("demo.desk.inn"), from: 0 },
    { title: t("demo.desk.map"), from: 0 },
    { title: t("demo.desk.tea") },
    { title: t("demo.desk.jar"), from: 3 },
  ],
  steps: [
    { do: "caption", text: t("demo.desk.two") },
    { do: "click", to: { selector: ".tabbrowser-tab", text: t("demo.desk.tea") } },
    { do: "wait", ms: 900 },
    { do: "click", to: { selector: ".tabbrowser-tab", text: t("demo.desk.inn") } },
    { do: "wait", ms: 900 },
    { do: "caption", text: t("demo.desk.only") },
    { do: "click", to: "#nora-desk-button" },
    { do: "until", see: ".nora-desk-tidy" },
    { do: "wait", ms: 700 },
    { do: "click", to: ".nora-desk-tidy" },
    { do: "caption", text: t("demo.desk.kept") },
    { do: "wait", ms: 2600 },
    { do: "caption", text: t("demo.desk.back") },
    { do: "click", to: "#nora-desk-button" },
    { do: "until", see: ".nora-desk-open" },
    { do: "wait", ms: 900 },
    { do: "click", to: { selector: ".nora-desk-open", text: t("demo.desk.tea") } },
    { do: "caption", text: t("demo.desk.together") },
    { do: "wait", ms: 2600 },
  ],
});
