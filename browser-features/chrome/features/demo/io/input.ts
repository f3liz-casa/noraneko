// SPDX-License-Identifier: MPL-2.0
// 本物の UI を動かす、合成した入力。自分が出した入力と、人の入力とを見分ける。

import type { Chord } from "../ops/script.ts";
import type { Point } from "../ops/motion.ts";

const win = window as any;

let own = 0;
function asOwn<T>(f: () => T): T {
  own++;
  try {
    return f();
  } finally {
    own--;
  }
}

let pressed: { at: Point; button: number } | null = null;

function mouse(type: string, at: Point, button = 0, clickCount = 1): void {
  const buttons = type === "mousedown" ? [1, 4, 2][button] : 0;
  asOwn(() =>
    win.synthesizeMouseEvent(type, at.x, at.y, { button, buttons, clickCount }, {
      isDOMEventSynthesized: false,
      isAsyncEnabled: false,
    }));
}

export const hover = (at: Point): void => mouse("mousemove", at);

export function press(at: Point, button: number, count: number): void {
  pressed = { at, button };
  mouse("mousedown", at, button, count);
}

export function release(at: Point, button: number, count: number): void {
  pressed = null;
  mouse("mouseup", at, button, count);
  // 右クリックの menu は、OS からの合図(contextmenu)で開くもの
  if (button === 2) mouse("contextmenu", at, 2, count);
}

/** 押したままなら離し、どこも指していないことにする */
export function letGo(): void {
  if (pressed) release(pressed.at, pressed.button === 2 ? 1 : pressed.button, 0);
  hover({ x: -10, y: -10 });
}

export function key({ key, modifiers }: Chord): void {
  const mac = Services.appinfo.OS === "Darwin";
  const names = modifiers.map((m) => (m === "Accel" ? (mac ? "Meta" : "Control") : m));
  const tip = (Cc as any)["@mozilla.org/text-input-processor;1"].createInstance((Ci as any).nsITextInputProcessor);
  if (!tip.beginInputTransaction(window, () => true)) throw new Error("いまは打鍵できない(ほかの入力の途中)");
  const make = (k: string) => {
    const code = win.KeyboardEvent[`DOM_VK_${k.replace("Arrow", "").replace(/^Enter$/, "RETURN").toUpperCase()}`] ?? 0;
    return new win.KeyboardEvent("", { key: k, keyCode: code });
  };
  asOwn(() => {
    for (const n of names) tip.keydown(make(n));
    const chars = modifiers.includes("Shift") ? key : names.length ? key.toLowerCase() : key;
    const event = make([...key].length === 1 ? chars : key);
    tip.keydown(event);
    tip.keyup(event);
    for (const n of names.reverse()) tip.keyup(make(n));
  });
}

/** 人が触ったら知らせる。すこし触れただけの mouse の揺れは見逃す */
export function onHuman(tell: () => void): () => void {
  const SLACK = 24;
  let first: Point | null = null;
  const heard = (e: any) => {
    if (own) return;
    if (e.type === "mousemove") {
      first ??= { x: e.screenX, y: e.screenY };
      if (Math.hypot(e.screenX - first.x, e.screenY - first.y) < SLACK) return;
    }
    // Esc は「止める」のためだけに使う。ほかの入力は、そのまま本人のものとして通す
    if (e.type === "keydown" && e.key === "Escape") {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
    tell();
  };
  const types = ["keydown", "mousedown", "wheel", "touchstart", "mousemove"];
  for (const type of types) window.addEventListener(type, heard, { capture: true, passive: false });
  return () => {
    for (const type of types) window.removeEventListener(type, heard, { capture: true });
  };
}
