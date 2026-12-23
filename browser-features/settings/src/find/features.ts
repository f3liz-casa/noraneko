// SPDX-License-Identifier: MPL-2.0
// 探せるもの。どれも写さずに、その場で読む(docs/decisions/0011、0020):
//
//   設定      Firefox の設定(firefox/host.ts)と、noraneko 自身の pref
//   メニュー  窓のメニューバー。Firefox のものも、noraneko が足したものも、そこにあれば出る
//
// noraneko が書くのは「言いかえ」だけ(pages.json の settings.find.words)。
// 「文字の大きさ」と思っている人が、「既定のズーム」に着けるように。

import { t } from "@nora/shared/nora-ui/i18n/mod.ts";
import { SECTIONS, type SectionId } from "../firefox/groups.ts";
import type { FirefoxHost } from "../firefox/host.ts";
import type { BoolPref } from "../lib/prefs.ts";
import type { Doc } from "./match.ts";

declare const ChromeUtils: any;

/** 設定の中の行き先 */
export interface Place {
  section: SectionId;
  /** その場所の要素の id。見つからなければ次を */
  ids: string[];
}

export interface Feature extends Doc {
  /** どこにあるか(「見た目と読みやすさ › フォント」) */
  where: string;
  /** キーがあれば */
  keys?: string;
  /** 設定なら行き先、メニューならすること */
  place?: Place;
  run?: () => void;
}

const WORDS = 8;
const OPTIONS = 4;
const WHERE = 4;
const DESC = 3;
const JOIN = " › ";

/** 言いかえ。無ければ空 */
function wordsFor(id: string): string {
  const key = `settings.find.words.${id}`;
  const found = t(key);
  return found === key ? "" : found;
}

/** メニューにあっても出さないもの。お願いごと(ログイン、宣伝、他の端末へ)と、いま居る頁 */
const NOT_FROM_MENU = new Set([
  "sync-setup",
  "bookmarksRemoteTabsPromo",
  "helpSwitchDevice",
  "menu_referralsPage",
  "feedbackPage",
  "menu_genaiChatSidebar",
  "menu_tabsSidebar",
  "menu_newAIWindow",
  "menu_newClassicWindow",
  "menu_preferences",
]);
/** 「編集」は、字を直しているときのもの。頁の中を探すだけ出す */
const FROM_EDIT = new Set(["menu_find"]);

export function menuFeatures(win: any): Feature[] {
  const bar = win?.document?.getElementById("main-menubar");
  if (!bar) return [];
  const { ShortcutUtils } = ChromeUtils.importESModule("resource://gre/modules/ShortcutUtils.sys.mjs");
  const keysOf = (item: any) => {
    const key = item.getAttribute("key") && win.document.getElementById(item.getAttribute("key"));
    return key ? ShortcutUtils.prettifyShortcut(key) : item.getAttribute("acceltext") || undefined;
  };
  const out: Feature[] = [];
  const walk = (popup: any, path: string[], edit: boolean) => {
    for (const item of popup?.children ?? []) {
      const label = item.getAttribute("label");
      if (!label || item.hidden) continue;
      if (item.localName === "menu") walk(item.menupopup, [...path, label], edit || item.id === "edit-menu");
      else if (item.localName === "menuitem" && item.id && !item.disabled && !NOT_FROM_MENU.has(item.id) && (!edit || FROM_EDIT.has(item.id))) {
        out.push({
          id: `menu:${item.id}`,
          title: label.replace(/(\.\.\.|…)$/, ""),
          where: [t("settings.find.menu"), ...path].join(JOIN),
          keys: keysOf(item),
          more: [[WORDS, wordsFor(item.id)], [WHERE, path.join(" ")]],
          run: () => item.doCommand(),
        });
      }
    }
  };
  walk(bar, [], false);
  return out;
}

async function firefoxFeatures(ff: FirefoxHost, nameOf: (g: string, label: string | null) => string): Promise<Feature[]> {
  const pages = await Promise.all(SECTIONS.flatMap((s) => s.groups.filter((g) => ff.has(g)).map(async (g) => {
    const [label, { desc, options, items }] = await Promise.all([ff.labelOf(g), ff.itemsOf(g)]);
    const title = nameOf(g, label);
    const section = t(`settings.${s.id}.title`);
    const card = `g-${g}`;
    const out: Feature[] = [{
      id: g,
      title,
      where: section,
      more: [[WORDS, wordsFor(g)], [OPTIONS, options.join(" / ")], [DESC, desc]],
      place: { section: s.id, ids: [card] },
    }];
    for (const i of items) {
      if (!i.label || i.label === title) continue;
      out.push({
        id: `${g}.${i.id}`,
        title: i.label,
        where: [section, title].join(JOIN),
        more: [[OPTIONS, i.options.join(" / ")], [WHERE, title], [DESC, i.desc]],
        place: { section: s.id, ids: [`setting-control-${i.id}`, card] },
      });
    }
    return out;
  })));
  // 同じ行が二つの group に出ることがある(ピクチャーインピクチャーなど)。先のほうだけ
  const seen = new Set<string>();
  return pages.flat().filter((f) => {
    const [, item] = f.id.split(".");
    if (!item) return true;
    if (seen.has(item)) return false;
    seen.add(item);
    return true;
  });
}

const prefFeatures = (prefs: Partial<Record<SectionId, BoolPref[]>>): Feature[] =>
  (Object.entries(prefs) as [SectionId, BoolPref[]][]).flatMap(([section, list]) => list.map((p) => ({
    id: p.key,
    title: t(`${p.text}.label`),
    where: [t(`settings.${section}.title`), t("settings.own.title")].join(JOIN),
    more: [[WORDS, wordsFor(p.text.split(".").at(-1)!)], [DESC, t(`${p.text}.desc`)]] as Feature["more"],
    place: { section, ids: [p.key] },
  })));

export async function gather(
  ff: FirefoxHost | null | undefined,
  prefs: Partial<Record<SectionId, BoolPref[]>>,
  nameOf: (g: string, label: string | null) => string,
): Promise<Feature[]> {
  const win = (window as any).browsingContext?.topChromeWindow;
  return [...prefFeatures(prefs), ...(ff ? await firefoxFeatures(ff, nameOf) : []), ...menuFeatures(win)];
}
