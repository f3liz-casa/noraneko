// SPDX-License-Identifier: MPL-2.0
// 机の外に居る番(modules/DeskKeeper.sys.mts、docs/decisions/0021)。
// 本物の窓での動きは headless(one-away.js、resting.js)が見る。ここは、試すのに時間のかかる「待っても来ない」。
import { test } from "node:test";
import assert from "node:assert/strict";
import { mindDesk, sit } from "../modules/DeskKeeper.sys.mts";

const never = new Promise<void>(() => {});
const tick = () => new Promise<void>((r) => setTimeout(r));

function fakeWindow() {
  const tabs = [
    { name: "見えている", hidden: false, by: "" },
    { name: "机がしまった", hidden: true, by: "noraneko-desk" },
    { name: "拡張が隠した", hidden: true, by: "tree@example" },
  ];
  const timers: (() => void)[] = [];
  let restored = () => {};
  return {
    gBrowser: { tabs, showTab: (tab: (typeof tabs)[number]) => { tab.hidden = false; } },
    SessionStore: { getCustomTabValue: (tab: (typeof tabs)[number]) => tab.by },
    addEventListener: (_: string, f: () => void) => { restored = f; },
    setTimeout: (f: () => void) => timers.push(f),
    restore: () => restored(),
    runOut: () => timers.splice(0).forEach((f) => f()),
    hidden: () => tabs.filter((t) => t.hidden).map((t) => t.name),
  };
}
const BOTH = ["机がしまった", "拡張が隠した"];
const OTHERS = ["拡張が隠した"];

test("機能が起きてこないまま止まっても、待ちきったら帯に戻す。ほかの拡張が隠したものは触らない", async () => {
  const win = fakeWindow();
  mindDesk(win, never);
  await tick();
  assert.deepEqual(win.hidden(), BOTH);
  win.restore();
  assert.deepEqual(win.hidden(), BOTH, "まだ待っている");
  win.runOut();
  assert.deepEqual(win.hidden(), OTHERS);
});

test("機能が遅いだけなら、窓が先に戻っても、待ってから見る", async () => {
  const win = fakeWindow();
  let up = () => {};
  mindDesk(win, new Promise<void>((r) => { up = r; }));
  win.restore();
  sit(win);
  up();
  await tick();
  win.runOut();
  assert.deepEqual(win.hidden(), BOTH);
});

test("起きるのに失敗したら、すぐ戻す", async () => {
  const win = fakeWindow();
  mindDesk(win, Promise.reject(new Error("わざと")));
  await tick();
  assert.deepEqual(win.hidden(), OTHERS);
});

test("机を切ったら、戻す", async () => {
  const win = fakeWindow();
  mindDesk(win, Promise.resolve());
  const leave = sit(win);
  await tick();
  assert.deepEqual(win.hidden(), BOTH);
  leave();
  assert.deepEqual(win.hidden(), OTHERS);
});
