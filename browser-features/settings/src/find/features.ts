// SPDX-License-Identifier: MPL-2.0
// 探せるもの。どれも写さずに、その場で読む(docs/decisions/0011、0020):
//
//   設定      章に並べたもの(chapters.ts)。Firefox の設定(firefox/host.ts)と、noraneko 自身の pref
//   メニュー  窓のメニューバー。Firefox のものも、noraneko が足したものも、そこにあれば出る
//
// noraneko が書くのは「言いかえ」だけ(pages.json の settings.find.words)。
// 「文字の大きさ」と思っている人が、「既定のズーム」に着けるように。

import { t } from "@nora/shared/nora-ui/i18n/mod.ts";
import { type Card, cardId, type ChapterId, CHAPTERS, partsOf } from "../chapters.ts";
import type { FirefoxHost } from "../firefox/host.ts";
import { ownPref } from "../lib/prefs.ts";
import { said } from "../lib/said.ts";
import { type Doc, TITLE } from "./match.ts";

declare const ChromeUtils: any;

/** 設定の中の行き先 */
export interface Place {
  chapter: ChapterId;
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
const wordsFor = (id: string): string => said(`settings.find.words.${id}`) ?? "";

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

/** 一枚と、その中の行。Firefox の行も noraneko の行も、置いた順に */
async function cardFeatures(chapter: ChapterId, c: Card, ff: FirefoxHost | null, nameOf: (c: Card) => string): Promise<Feature[]> {
  const parts = ff ? partsOf(c).filter((p) => ff.has(p.group)) : [];
  const title = nameOf(c);
  const found = await Promise.all(parts.map((p) => ff!.itemsOf(p)));
  const inside = found.filter((i) => i !== null);
  if (!inside.length && c.parts.every((p) => "group" in p)) return [];
  const where = t(`settings.chapter.${chapter}.title`);
  const here = (id: string) => ({ chapter, ids: [id, cardId(c.id)] });
  const out: Feature[] = [{
    id: c.id,
    title,
    where,
    // 題を替えていても、もとの名前で同じように着けるように(人に「DNS over HTTPS を」と言われて来る)
    more: [[WORDS, wordsFor(c.id)], [TITLE, c.titled ? "" : ff?.headOf(c.id)?.label ?? ""], [OPTIONS, inside.flatMap((i) => i.options).join(" / ")], [DESC, inside.map((i) => i.desc).join(" ")]],
    place: { chapter, ids: [cardId(c.id)] },
  }];
  for (const p of c.parts) {
    if ("own" in p) {
      const { key, text } = ownPref(p.own);
      out.push({
        id: key,
        title: t(`${text}.label`),
        where: [where, title].join(JOIN),
        more: [[WORDS, wordsFor(text.split(".").at(-1)!)], [DESC, t(`${text}.desc`)]],
        place: here(key),
      });
      continue;
    }
    if ("door" in p) {
      const said = `settings.door.${p.door}`;
      out.push({
        id: `door-${p.door}`,
        title: t(`${said}.label`),
        where: [where, title].join(JOIN),
        more: [[WORDS, wordsFor(p.door)], [DESC, t(`${said}.desc`)]],
        place: here(`door-${p.door}`),
      });
      continue;
    }
    for (const i of found[parts.indexOf(p)]?.items ?? []) {
      if (!i.label || i.label === title) continue;
      out.push({
        id: `${c.id}.${i.id}`,
        title: i.label,
        where: [where, title].join(JOIN),
        more: [[WORDS, wordsFor(i.id)], [OPTIONS, i.options.join(" / ")], [WHERE, title], [DESC, i.desc]],
        place: here(`setting-control-${i.id}`),
      });
    }
  }
  return out;
}

export async function gather(ff: FirefoxHost | null | undefined, nameOf: (c: Card) => string): Promise<Feature[]> {
  const win = (window as any).browsingContext?.topChromeWindow;
  const cards = await Promise.all(CHAPTERS.flatMap((ch) => ch.cards.map((c) => cardFeatures(ch.id, c, ff ?? null, nameOf))));
  return [...cards.flat(), ...menuFeatures(win)];
}
