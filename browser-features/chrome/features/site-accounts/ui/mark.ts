// SPDX-License-Identifier: MPL-2.0
// アドレスバーの印。コンテナーのタブには Firefox の印が出るので、足すのは「ふだんのアカウント」の一つだけ。

import css from "./mark.css?inline";
import { t } from "../../../lib/i18n.ts";

export const MARK_ID = "nora-site-accounts";

export interface Mark {
  node: any;
  show(visible: boolean): void;
  remove(): void;
}

/** Firefox の印の隣に置く。アドレスバーの無い窓では null */
export function createMark(): Mark | null {
  const native = document.getElementById("userContext-icons");
  if (!native) return null;
  const doc = document as any;

  const sheet = new CSSStyleSheet();
  sheet.replaceSync(css);
  doc.adoptedStyleSheets.push(sheet);

  const node = doc.createXULElement("hbox");
  node.id = MARK_ID;
  node.setAttribute("role", "button"); // toolbartabstop が、これで button と見て Tab と Enter を渡す
  node.setAttribute("aria-haspopup", "menu");
  node.hidden = true;
  const label = doc.createXULElement("label");
  node.append(label);
  native.before(node);

  return {
    node,
    show(visible) {
      if (visible) {
        label.setAttribute("value", t("site-accounts.none"));
        node.setAttribute("aria-label", t("site-accounts.none"));
        node.setAttribute("tooltiptext", t("site-accounts.tooltip"));
      }
      node.hidden = !visible;
    },
    remove() {
      node.remove();
      doc.adoptedStyleSheets = doc.adoptedStyleSheets.filter((s: CSSStyleSheet) => s !== sheet);
    },
  };
}
