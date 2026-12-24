// SPDX-License-Identifier: MPL-2.0
// 小さな吹き出し。いまどうなっていて、押すとどうなるかを言う。その場で作って、閉じたら片づける。

import css from "./ask.css?inline";
import { t } from "../../../lib/i18n.ts";

export const ASK_ID = "nora-same-answer";

interface Same {
  kind: string;
  value: number;
  now: number;
  sites: string[];
}

interface Answers {
  /** ほかのサイトも、そうする。返り値で、もとに戻す */
  yes(): Promise<() => Promise<void>>;
  /** いまのまま */
  no(): void;
}

/** 名前を見せるサイトの数 */
const NAMES = 3;

/** その答えを出した所。見えているうちの、はじめの一つ。どれも無ければアドレスバー */
const ANCHORS: Record<string, string[]> = {
  zoom: ["urlbar-zoom-button"],
  passwords: ["password-notification-icon"],
};
const PERMISSION = ["identity-permission-box", "blocked-permissions-container"];

function anchorOf(kind: string): Element | null {
  const near = (ANCHORS[kind] ?? PERMISSION).map((id) => document.getElementById(id));
  return near.find((el) => el?.getBoundingClientRect().width) ?? document.getElementById("urlbar");
}

function put<K extends keyof HTMLElementTagNameMap>(tag: K | "moz-button" | "moz-button-group", props: Record<string, unknown> = {}, ...children: Node[]): HTMLElement {
  const el = document.createElementNS("http://www.w3.org/1999/xhtml", tag) as HTMLElement;
  Object.assign(el, props);
  el.append(...children);
  return el;
}

/** 開く。返り値で閉じる。いま読んでいる所から、焦点は取らない */
export function openAsk({ kind, value, now, sites }: Same, { yes, no }: Answers): () => void {
  const doc = document as any;
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(css);
  doc.adoptedStyleSheets.push(sheet);

  const panel = doc.createXULElement("panel");
  panel.id = ASK_ID;
  for (const [name, v] of Object.entries({
    type: "arrow",
    role: "alertdialog", // 目で見えない人にも、開いたときに同じだけ伝わる
    flip: "slide",
    noautofocus: "true",
    consumeoutsideclicks: "false", // ほかの所を押したら閉じて、その押したことも、ちゃんと届く
    tabspecific: "true",
    "aria-labelledby": `${ASK_ID}-title`,
    "aria-describedby": `${ASK_ID}-text`,
  })) panel.setAttribute(name, v);

  const names = sites.slice(0, NAMES).join(" / ");
  const more = sites.length - NAMES;
  const vars = {
    percent: Math.round(value * 100),
    now: Math.round(now * 100),
    names: more > 0 ? t("same.more", { names, n: more }) : names,
  };
  const title = put("h2", { id: `${ASK_ID}-title`, textContent: t(`same.${kind}.ask`, vars) });
  const text = put("div", { id: `${ASK_ID}-text` },
    put("p", { textContent: t(`same.${kind}.seen`, vars) }),
    put("p", { textContent: t(`same.${kind}.now`, vars) }));
  const buttons = put("moz-button-group");
  const close = () => panel.hidePopup();
  const button = (name: string, label: string, press: () => unknown, type = "default") => {
    const el = put("moz-button", { label, type, className: name });
    el.addEventListener("click", async () => {
      for (const b of buttons.children) (b as any).disabled = true; // 二度押しても、一度
      try {
        await press();
      } catch (error) {
        console.error("[same-answer]", error);
        close();
      }
    });
    return el;
  };
  buttons.append(
    button("yes", t(`same.${kind}.yes`, vars), async () => {
      const back = await yes();
      const done = t(`same.${kind}.done`, vars);
      title.textContent = done;
      text.remove();
      panel.removeAttribute("aria-describedby");
      buttons.replaceChildren(button("undo", t("same.undo"), async () => {
        await back();
        close();
      }));
      (window as any).A11yUtils?.announce({ raw: done });
    }, "primary"),
    button("no", t(`same.${kind}.no`, vars), () => {
      no();
      close();
    }),
  );

  panel.append(put("div", { className: "body" }, title, text, buttons));
  panel.addEventListener("popuphidden", (e: Event) => {
    if (e.target !== panel) return;
    panel.remove();
    doc.adoptedStyleSheets = doc.adoptedStyleSheets.filter((s: CSSStyleSheet) => s !== sheet);
  });
  document.getElementById("mainPopupSet")!.append(panel);
  panel.openPopup(anchorOf(kind), "bottomright topright");
  return close;
}
