// SPDX-License-Identifier: MPL-2.0
// タブを「用事」にまとめる決まり。Gecko に触らない(試験は node で回る)。
//
// 用事 = つながりのあるタブの集まり。人が何も決めなくても、開きかたから分かる:
//   - ページから開いたタブは、そのページと同じ用事
//   - 新しいタブは新しい用事。ただし、机の上にある用事と同じサイトへ行ったら、その用事に入る
//   - 人が Firefox のグループにまとめたら、それが用事。いつも人の決めたほうが勝つ

export interface DeskTab {
  key: string;
  /** つながりから決まった用事 */
  errand: string;
  /** その用事が始まった検索の言葉(あれば) */
  words?: string;
  group?: { id: string; label: string };
  title: string;
  site: string | null;
  lastUsed: number;
  pinned: boolean;
  selected: boolean;
  /** 「続き」に置いてある(この機能が隠した)か */
  resting: boolean;
  /** 音が鳴っている、カメラを使っているなど、しまってはいけないか */
  busy: boolean;
}

export interface Errand {
  id: string;
  name: string;
  tabs: DeskTab[];
  /** 一枚でもしまってあるか。半端なときも「続き」に出して、どこからも見えないタブを作らない */
  resting: boolean;
  lastUsed: number;
}

export const errandId = (tab: DeskTab): string => (tab.group ? `group:${tab.group.id}` : tab.errand);

/** タブの並びのまま用事にまとめる。固定したタブは、どの用事でもない(いつも机にある) */
export function errandsOf(tabs: readonly DeskTab[]): Errand[] {
  const byId = new Map<string, DeskTab[]>();
  for (const tab of tabs) {
    if (tab.pinned) continue;
    const id = errandId(tab);
    byId.set(id, [...(byId.get(id) ?? []), tab]);
  }
  return [...byId].map(([id, members]) => ({
    id,
    name: nameOf(members),
    tabs: members,
    resting: members.some((t) => t.resting),
    lastUsed: Math.max(...members.map((t) => t.lastUsed)),
  }));
}

/** 人が付けた名前 → 始まりの検索の言葉 → 最初のページの題 */
export function nameOf(tabs: readonly DeskTab[]): string {
  const said = tabs.find((t) => t.group?.label)?.group!.label;
  return said || tabs.find((t) => t.words)?.words || tabs[0]?.title || "";
}

/** 「続き」に並べるもの。新しく使った順 */
export const resting = (errands: readonly Errand[]): Errand[] =>
  errands.filter((e) => e.resting).sort((a, b) => b.lastUsed - a.lastUsed);

/** いま片づけてよい用事。見ている用事と、音やカメラを使っている用事は机に残す */
export const tidyable = (errands: readonly Errand[]): Errand[] =>
  errands.filter((e) => e.tabs.some((t) => !t.resting) && !e.tabs.some((t) => t.selected || t.busy));

/** ひとりのタブがサイトへ行ったとき、入る用事。無ければ null(自分の用事のまま) */
export function joinBySite(tab: DeskTab, tabs: readonly DeskTab[]): string | null {
  if (!tab.site || tab.group || tab.pinned) return null;
  if (tabs.some((t) => t.key !== tab.key && t.errand === tab.errand)) return null; // もう仲間がいる
  const near = tabs
    .filter((t) => t.key !== tab.key && !t.pinned && !t.resting && !t.group && t.site === tab.site)
    .sort((a, b) => b.lastUsed - a.lastUsed)[0];
  return near ? near.errand : null;
}

export type Sheet = "first" | "middle" | "last";

/** 帯で一枚の紙に載せるタブ: となり合う、同じ用事の二枚以上。Firefox のグループは Firefox が印を付ける */
export function sheets(tabs: readonly DeskTab[]): Map<string, Sheet> {
  const shown = tabs.filter((t) => !t.resting && !t.pinned);
  const same = (a?: DeskTab, b?: DeskTab) => !!a && !!b && !a.group && !b.group && a.errand === b.errand;
  const out = new Map<string, Sheet>();
  shown.forEach((t, i) => {
    const before = same(shown[i - 1], t), after = same(t, shown[i + 1]);
    if (before || after) out.set(t.key, !before ? "first" : !after ? "last" : "middle");
  });
  return out;
}

/** 日の名前。夜ふかしは前の日のうち(朝 4 時に替わる) */
export function dayOf(ms: number): string {
  const d = new Date(ms - 4 * 3_600_000);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].join("-");
}

/** 何日前の日か(0 = 今日) */
export function daysAgo(ms: number, now: number): number {
  const start = (t: number) => {
    const d = new Date(t - 4 * 3_600_000);
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  };
  return Math.max(0, Math.round((start(now) - start(ms)) / 86_400_000));
}
