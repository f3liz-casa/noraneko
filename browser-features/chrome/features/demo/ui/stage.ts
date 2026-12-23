// SPDX-License-Identifier: MPL-2.0
// 実演のカーソルと字幕を描く。
//
// 窓の中の層は top layer に置く(アドレスバーの候補など、あとから top layer に出るものがあれば、置き直す)。
// panel や menu は OS から見ると別の窓で、窓の中の層はその上に出られない。なので、開いている popup の
// 中にも同じ層を一枚ずつ入れて、同じ場所に描く。それぞれは端で切れて、合わせると一つのカーソルに見える。

import css from "./stage.css?inline";
import type { Point } from "../ops/motion.ts";
import { openPopups } from "../io/scene.ts";

const doc = document as any;
const root = doc.documentElement;
const HTML = "http://www.w3.org/1999/xhtml";
const ARROW = "M3 2 L3 20.5 L7.8 16.2 L10.9 23.2 L14.2 21.8 L11.2 14.9 L17.6 14.4 Z";
const calm = () => matchMedia("(prefers-reduced-motion: reduce)")!.matches;

function div(className: string): any {
  const el = doc.createElementNS(HTML, "div");
  el.className = className;
  return el;
}

function makeLayer(): any {
  const layer = div("nora-demo-layer");
  layer.setAttribute("aria-hidden", "true");
  const cursor = div("cursor");
  const svg = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 28 28");
  const path = doc.createElementNS("http://www.w3.org/2000/svg", "path");
  for (const [k, v] of Object.entries({ d: ARROW, fill: "#1c1c1e", stroke: "#fff", "stroke-width": "1.8", "stroke-linejoin": "round" })) path.setAttribute(k, v);
  svg.append(path);
  cursor.append(svg);
  layer.append(cursor);
  return layer;
}

export interface Stage {
  readonly at: Point;
  moveTo(p: Point): void;
  press(down: boolean): void;
  ripple(): void;
  caption(text: string): void;
  keys(text: string): void;
  remove(): void;
}

export function createStage(start: Point): Stage {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(css);
  doc.adoptedStyleSheets.push(sheet);
  root.setAttribute("nora-demo", "true");

  const main = makeLayer();
  const words = div("words");
  const [keys, caption] = [div("keys"), div("caption")];
  words.append(keys, caption);
  main.removeAttribute("aria-hidden");
  main.firstChild.setAttribute("aria-hidden", "true");
  caption.setAttribute("role", "status"); // 字幕は、読み上げにも
  main.append(words);
  main.setAttribute("popover", "manual");
  root.append(main);
  main.showPopover();

  let at = start;
  const inPopups = new Map<any, any>();

  const place = (layer: any) => {
    const o = layer.getBoundingClientRect();
    layer.querySelector(".cursor").style.transform = `translate(${at.x - o.x - 3}px, ${at.y - o.y - 2}px)`;
  };
  const layers = () => [main, ...inPopups.values()];
  const draw = () => layers().forEach(place);

  const enter = (popup: any) => {
    if (inPopups.has(popup)) return;
    const layer = makeLayer();
    inPopups.set(popup, layer);
    popup.append(layer);
    place(layer);
  };
  const leave = (popup: any) => {
    inPopups.get(popup)?.remove();
    inPopups.delete(popup);
  };
  const isPopup = (el: any) => el.localName === "panel" || el.localName === "menupopup";
  const onShown = (e: any) => { if (isPopup(e.target)) enter(e.target); };
  const onHidden = (e: any) => leave(e.target);
  // あとから top layer に出たものの上へ、置き直す
  const onToggle = (e: any) => {
    if (e.target === main || e.newState !== "open") return;
    main.hidePopover();
    main.showPopover();
  };
  doc.addEventListener("popupshown", onShown, true);
  doc.addEventListener("popuphidden", onHidden, true);
  doc.addEventListener("toggle", onToggle, true);
  openPopups().forEach(enter);
  draw();

  return {
    get at() { return at; },
    moveTo(p) {
      at = p;
      draw();
    },
    press(down) {
      for (const layer of layers()) layer.querySelector(".cursor").toggleAttribute("pressed", down);
    },
    ripple() {
      for (const layer of layers()) {
        const o = layer.getBoundingClientRect();
        const ring = div("ripple");
        ring.style.left = `${at.x - o.x}px`;
        ring.style.top = `${at.y - o.y}px`;
        layer.prepend(ring);
        layer.append(layer.querySelector(".cursor")); // 矢印は波紋の上
        const frames = calm() ? [{ opacity: 1 }, { opacity: 1 }] : [{ scale: 0.2, opacity: 1 }, { scale: 1, opacity: 0 }];
        ring.animate(frames, { duration: 450, easing: "ease-out" }).finished.then(() => ring.remove(), () => ring.remove());
      }
    },
    caption(text) { caption.textContent = text; },
    keys(text) { keys.textContent = text; },
    remove() {
      doc.removeEventListener("popupshown", onShown, true);
      doc.removeEventListener("popuphidden", onHidden, true);
      doc.removeEventListener("toggle", onToggle, true);
      for (const layer of layers()) layer.remove();
      inPopups.clear();
      root.removeAttribute("nora-demo");
      doc.adoptedStyleSheets = doc.adoptedStyleSheets.filter((s: CSSStyleSheet) => s !== sheet);
    },
  };
}
