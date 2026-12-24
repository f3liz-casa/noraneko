// SPDX-License-Identifier: MPL-2.0

/**
 * 声かけのうち、pref で止められないものを、窓の見た目のほうで止める(docs/decisions/0012)。
 * pref で止まるものは modules/Quiet.sys.mts の表へ。ここには足さない。
 */

import css from "./quiet.css?inline";

export function init(): void {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(css);
  (document as any).adoptedStyleSheets.push(sheet);
}

export function _metadata() {
  return { moduleName: "quiet", dependencies: [], softDependencies: [] };
}
