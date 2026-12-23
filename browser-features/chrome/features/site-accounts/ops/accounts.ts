// SPDX-License-Identifier: MPL-2.0
// どのコンテナーを「このサイトのアカウント」として並べるか。Gecko に触らない(試験は node で回る)。

/** コンテナー無しの userContextId */
export const NONE = 0;

export interface SiteAccounts {
  /** このサイトで使っているコンテナー(いまのものを必ず含む)。並びは押す場所が動かないよう、いつも同じ */
  used: number[];
  /** まだ使っていないコンテナー */
  others: number[];
}

/**
 * @param current いまのタブのコンテナー
 * @param all     コンテナーの並び(設定で並べた順)。NONE は書かない
 * @param usedBy  このサイトの cookie かタブを持つコンテナー
 */
export function siteAccounts(current: number, all: readonly number[], usedBy: ReadonlySet<number>): SiteAccounts {
  const used: number[] = [];
  const others: number[] = [];
  for (const id of [NONE, ...all]) (id === current || usedBy.has(id) ? used : others).push(id);
  return { used, others };
}

/** コンテナー無しのタブにも印を出すか。ほかのコンテナーでも使っているサイトのときだけ */
export const needsMark = (current: number, accounts: SiteAccounts): boolean =>
  current === NONE && accounts.used.length > 1;

export interface OpenTab {
  userContextId: number;
  url: string;
}

/** 同じページを、そのコンテナーでもう開いているタブ(# から後ろは見ない) */
export function samePageTab<T extends OpenTab>(tabs: readonly T[], userContextId: number, url: string): T | undefined {
  const bare = (u: string) => u.replace(/#.*$/, "");
  return tabs.find((t) => t.userContextId === userContextId && bare(t.url) === bare(url));
}
