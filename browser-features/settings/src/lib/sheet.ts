// SPDX-License-Identifier: MPL-2.0
// 見たものを一枚の文字にする(AI や人に見せる用。画面と同じ情報)

import type { DropInspection } from "./privileged.ts";
import { contactList } from "./contact.ts";
import { shapeOf } from "./shape.ts";
import { boundOf, linesOf } from "./grants.ts";
import { t } from "@nora/shared/nora-ui/i18n/mod.ts";

export function sheetText(d: DropInspection): string {
  const attested = d.attestations.map((a) => `${a.who}=${a.ok ? "ok" : "NG"}`).join(", ");
  const contact = contactList(d.manifest.contact).join(" ") || "-";
  // 画面と同じ約束の強さで書く。確かめられない印を、天井として書かない
  const bound = boundOf(d, shapeOf(d).sandboxed);
  const lines = (linesOf(d) ?? []).map((l) => `  - ${l.text}`);
  const can = [`${t("drops.copy.bound")}: ${t(`drops.copy.bound_${bound}`)}`, ...lines].join("\n");
  return d.entries
    .map((e) =>
      [
        `# ${d.name}  ${d.uuid}  ${e.name}  ${e.id}  ${e.version}`,
        `registry: ${d.registry.name}  ${t("drops.copy.attest")}: ${attested}  ${t("drops.copy.contact")}: ${contact}`,
        `sha256: ${e.sha256}`,
        can,
        `${t("drops.sheet.matches")}: ${e.matches.join(", ") || t("drops.sheet.none")}`,
        `${t("drops.sheet.permissions")}: ${e.permissions.join(", ") || t("drops.sheet.none")}`,
        `${t("drops.sheet.functions")}: ${e.functions.join(", ") || t("drops.sheet.none")}`,
        ...e.sources.map((s) => `\n--- source/${s.path}(${t("drops.copy.written")})---\n${s.text}`),
        ...e.files.map((f) => `\n--- ${f.path}(${t("drops.sheet.run")})---\n${f.text}`),
      ].join("\n"),
    )
    .join("\n\n");
}
