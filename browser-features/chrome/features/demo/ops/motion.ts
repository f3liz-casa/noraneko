// SPDX-License-Identifier: MPL-2.0
// 手の動き。遠いほど少しだけ長く、出だしと終わりはゆっくり、まっすぐすぎない。

export interface Point {
  x: number;
  y: number;
}

/** 0→1。始まりと終わりで速さも加速も 0(人の手の動きに近い、最小躍度の形) */
export const ease = (t: number): number => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * c * (c * (c * 6 - 15) + 10);
};

/** 動く時間(ms)。距離の対数で延びる(Fitts の法則の形) */
export function travelMs(from: Point, to: Point): number {
  const d = Math.hypot(to.x - from.x, to.y - from.y);
  return d < 1 ? 0 : Math.round(Math.min(1100, 260 + 150 * Math.log2(1 + d / 50)));
}

/** t(0→1)のときの位置。弓なりは距離の 8%、40px まで */
export function along(from: Point, to: Point, t: number): Point {
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const d = Math.hypot(dx, dy);
  const e = ease(t);
  if (!d) return { ...to };
  const bow = Math.min(40, d * 0.08) * 4 * e * (1 - e);
  return { x: from.x + dx * e + (dy / d) * bow, y: from.y + dy * e - (dx / d) * bow };
}

/** 次の字までの間(ms)。区切りのあとは一息。毎回おなじに見せるため、でたらめは使わない */
export const typingMs = (char: string, index: number): number => (/[\s、。,.]/.test(char) ? 170 : 65 + ((index * 37) % 50));
