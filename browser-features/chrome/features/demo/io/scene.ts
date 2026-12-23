// SPDX-License-Identifier: MPL-2.0
// 舞台: 指す先をさがす、開いている popup を知る、終わったら始まる前の様子に戻す。

import type { Target } from "../ops/script.ts";
import type { Point } from "../ops/motion.ts";

const win = window as any;
const doc = document as any;

const shows = (el: any): boolean => {
  const r = el.getBoundingClientRect();
  const popup = el.closest("panel, menupopup");
  return r.width > 0 && r.height > 0 && (!popup || popup.state === "open") && el.checkVisibility({ visibilityProperty: true });
};

export function find(target: Exclude<Target, { x: number }>): any {
  const { selector, text = "" } = typeof target === "string" ? { selector: target } : target;
  const says = (el: any) => `${el.label ?? ""} ${el.getAttribute("label") ?? ""} ${el.textContent}`.includes(text);
  return [...doc.querySelectorAll(selector)].find((el) => shows(el) && says(el)) ?? null;
}

export function pointOf(target: Target): Point {
  if (typeof target === "object" && "x" in target) return { x: target.x, y: target.y };
  const el = find(target);
  if (!el) throw new Error(`見えていない: ${JSON.stringify(target)}`);
  el.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
}

export const openPopups = (): any[] => [...doc.querySelectorAll("panel, menupopup")].filter((p) => p.state === "open" || p.state === "showing");

/** 合成した click では、外を押しても popup が閉じない(閉じるのは OS の側の仕事)。同じことをここでする */
export function closePopupsAwayFrom(at: Point): void {
  const holds = (p: any) => {
    const r = p.getBoundingClientRect();
    return at.x >= r.left && at.x < r.right && at.y >= r.top && at.y < r.bottom;
  };
  const open = openPopups();
  if (open.some(holds)) return;
  for (const p of open) if (p.getAttribute("noautohide") !== "true") p.hidePopup();
}

/** いまの様子を覚え、戻す手を返す。実演が開いたタブと popup を片づけ、見ていたタブと焦点に戻る */
export function remember(): () => void {
  const gb = win.gBrowser;
  const tab = gb.selectedTab;
  const focused = doc.activeElement;
  const popups = new Set(openPopups());
  const opened = new Set<any>();
  const onOpen = (e: any) => opened.add(e.target);
  gb.tabContainer.addEventListener("TabOpen", onOpen);
  return () => {
    gb.tabContainer.removeEventListener("TabOpen", onOpen);
    for (const p of openPopups()) if (!popups.has(p)) p.hidePopup();
    if (tab.isConnected && gb.selectedTab !== tab) gb.selectedTab = tab;
    for (const t of opened) if (t.isConnected && !t.closing && t !== tab) gb.removeTab(t, { animate: false, skipSessionStore: true });
    if (focused?.isConnected && doc.activeElement !== focused) focused.focus();
  };
}

const MARK = "noraneko-demo";

/** 実演のためだけの窓。閉じても「最近閉じたウィンドウ」に残さない */
export async function freshWindow(): Promise<{ window: any; close(): Promise<void> }> {
  const { BrowserWindowTracker } = ChromeUtils.importESModule("resource:///modules/BrowserWindowTracker.sys.mjs" as any) as any;
  const w = await BrowserWindowTracker.promiseOpenWindow({ openerWindow: window });
  for (let i = 0; i < 100 && !w.noraneko?.demo; i++) await new Promise((r) => setTimeout(r, 100));
  const { SessionStore } = win;
  const close = async () => {
    if (!w.closed) {
      const gone = new Promise<void>((r) => w.addEventListener("unload", () => r(), { once: true }));
      w.close();
      await gone;
    }
    await new Promise((r) => setTimeout(r, 300)); // SessionStore が控え終わるまで
    const at = SessionStore.getClosedWindowData().findIndex((x: any) => x.extData?.[MARK]);
    if (at >= 0) SessionStore.forgetClosedWindow(at);
  };
  if (!w.noraneko?.demo) {
    await close();
    throw new Error("実演の窓の用意ができなかった");
  }
  SessionStore.setCustomWindowValue(w, MARK, "1");
  return { window: w, close };
}
