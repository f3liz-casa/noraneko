// SPDX-License-Identifier: MPL-2.0
// 「さっきの続き」に何を並べるか。DOM にも Gecko にも触らない(試験は node で回る)。

import type { ClosedTab, Highlight } from "./NewTab.tsx";

export const SHOWN_MAX = 8;

export type Going = Highlight & { closed?: { id: number; from: number | null } };

/** 時刻を ms に。Places は microseconds(16 桁)、SessionStore は ms(13 桁) */
export const ms = (ts?: number): number => (!ts ? 0 : ts > 1e14 ? ts / 1000 : ts);

/**
 * 閉じたタブと、最近見たものを、新しい順の一本にする。
 * 同じページが両方にあれば、途中から戻れる閉じたタブのほうを残す。同じページを何度閉じていても一行。
 */
export function continuing(closed: readonly ClosedTab[], highlights: readonly Highlight[]): Going[] {
  const rows: Going[] = [
    ...closed.map(({ id, from, ...page }) => ({ ...page, closed: { id, from } })),
    ...highlights,
  ];
  const byUrl = new Map<string, Going>();
  for (const row of rows) {
    const had = byUrl.get(row.url);
    if (!had) byUrl.set(row.url, row);
    else if (!had.favicon && row.favicon) byUrl.set(row.url, { ...had, favicon: row.favicon });
  }
  return [...byUrl.values()].sort((a, b) => ms(b.date) - ms(a.date)).slice(0, SHOWN_MAX);
}
