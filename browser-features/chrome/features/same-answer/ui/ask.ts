// SPDX-License-Identifier: MPL-2.0
// アドレスバーの中の一言。押すとそうして、同じ場所がそのまま「戻す」になる。

import css from "./ask.css?inline";
import { t } from "../../../lib/i18n.ts";

export const ASK_ID = "nora-same-answer";

interface Same {
  kind: string;
  value: number;
  sites: string[];
}

export interface Ask {
  /** accept は、戻しかたを返す */
  show(same: Same, accept: () => Promise<() => Promise<void>>): void;
  hide(): void;
  remove(): void;
}

/** 頁の印(翻訳、拡大)の手前に置く。アドレスバーの無い窓では null */
export function createAsk(): Ask | null {
  const actions = document.getElementById("page-action-buttons");
  if (!actions) return null;
  const doc = document as any;

  const sheet = new CSSStyleSheet();
  sheet.replaceSync(css);
  doc.adoptedStyleSheets.push(sheet);

  const node = doc.createXULElement("hbox");
  node.id = ASK_ID;
  node.setAttribute("role", "button"); // toolbartabstop が、これで button と見て Tab と Enter を渡す
  node.hidden = true;
  const label = doc.createXULElement("label");
  node.append(label);
  actions.before(node);

  let press: (() => Promise<void>) | null = null;
  const say = (text: string, tooltip: string) => {
    label.setAttribute("value", text);
    node.setAttribute("aria-label", text);
    node.setAttribute("tooltiptext", tooltip);
    node.hidden = false;
    // 目で見えない人にも同じだけ。いま読んでいるものは、さえぎらない
    (window as any).A11yUtils?.announce({ raw: text });
  };
  const hide = () => {
    press = null;
    node.hidden = true;
  };
  node.addEventListener("click", (e: MouseEvent) => {
    if (e.button !== 0) return;
    e.stopPropagation(); // アドレスバーの、押したら字を選ぶ動きに渡さない
    const run = press;
    press = null; // 二度押しても、一度
    run?.().catch((error) => {
      console.error("[same-answer]", error);
      hide();
    });
  });

  return {
    show({ kind, value, sites }, accept) {
      const vars = { percent: Math.round(value * 100), n: sites.length };
      press = async () => {
        const back = await accept();
        press = async () => {
          await back();
          hide();
        };
        say(t(`same.${kind}.done`, vars), t("same.undo"));
      };
      say(t(`same.${kind}.ask`, vars), t("same.why", { ...vars, sites: sites.slice(0, 3).join(" / ") }));
    },
    hide,
    remove() {
      node.remove();
      doc.adoptedStyleSheets = doc.adoptedStyleSheets.filter((s: CSSStyleSheet) => s !== sheet);
    },
  };
}
