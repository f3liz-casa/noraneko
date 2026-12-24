// SPDX-License-Identifier: MPL-2.0
import { t } from "@nora/shared/nora-ui/i18n/mod.ts";

/** 書いてある言葉だけ。無い key は null(t は key をそのまま返す) */
export const said = (key: string, vars?: Record<string, string | number>): string | null => {
  const s = t(key, vars);
  return s === key ? null : s;
};
