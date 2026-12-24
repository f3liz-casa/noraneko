// SPDX-License-Identifier: MPL-2.0
// 設定の並び。「何の設定か」ではなく「いつ触るか」で、四つの章に分ける(docs/decisions/0022)。
//
//   はじめに決める      一度決めたら、しばらく触らない
//   ときどき変える      使っているうちに、変えたくなる
//   こんなこともできる  知らなくても困らない
//   奥のほう            めったに触らない
//
// 章の中の順は、どの章でも同じ: 見た目 → タブ → ページ → さがす → ことば → 守り → 覚えるもの。
//
// 一枚は二とおり:
//   "zoom"             Firefox の group を丸ごと。見出しも Firefox のもの
//   card("links", …)   noraneko が題を付けて(pages.json の settings.card.<id>)、行を集めた一枚。
//                      Firefox の行も、noraneko の行も、同じ紙に載る。誰が作ったかでは分けない
//
// Firefox の行を分けて置くときは some(group, 行…)。残りは rest(group) を置いた所に全部出るので、
// Firefox が行を増やしても、無くならない。group ごとに rest は一つ(test/firefox_test.ts が見る)。

export type ChapterId = "first" | "often" | "also" | "deep";

/** 一枚に載せるもの。own は noraneko の行(lib/prefs.ts)、group は Firefox の group(rows が無ければ残り全部) */
export type Part = { own: string } | { group: string; rows?: string[] };
export type FirefoxPart = Extract<Part, { group: string }>;

export interface Card {
  id: string;
  /** noraneko が題を付ける。false なら Firefox の見出しのまま */
  titled: boolean;
  parts: Part[];
}

export interface Chapter {
  id: ChapterId;
  cards: Card[];
}

const own = (...keys: string[]): Part[] => keys.map((key) => ({ own: key }));
const some = (group: string, ...rows: string[]): Part[] => [{ group, rows }];
const rest = (group: string): Part[] => [{ group }];
const card = (id: string, ...parts: Part[][]): Card => ({ id, titled: true, parts: parts.flat() });

const chapter = (id: ChapterId, ...cards: (string | Card)[]): Chapter => ({
  id,
  cards: cards.map((c) => (typeof c === "string" ? { id: c, titled: false, parts: rest(c) } : c)),
});

export const CHAPTERS: Chapter[] = [
  chapter(
    "first",
    "appearance",
    "browserTheme",
    "windowDensity",
    "browserLayout",
    card("links", some("tabs", "tabsOpening")),
    "startupHome",
    "homepage",
    "defaultEngine",
    "browserLanguage",
    "downloads",
    "etpStatus",
    card("passwords", rest("passwords")),
  ),
  chapter(
    "often",
    "zoom",
    "fonts",
    "searchSuggestions",
    "firefoxSuggest",
    card("translations", own("browser.translations.automaticallyPopup"), rest("translations")),
    "cookiesAndSiteData",
    "history",
    "permissions",
    "notificationsEntry",
    card("savedPasswords", some("passwords", "manageSavedPasswords")),
    "payments",
    "addresses",
    "personalInfo",
    card("containers", some("tabs", "browserContainersbox"), rest("containers")),
    "siteContainers",
  ),
  chapter(
    "also",
    card("cat", own("noraneko.desk.enabled", "noraneko.trackpad.swipe-to-opener", "noraneko.downloadbar.enable", "noraneko.same.ask")),
    card("newtab", own("noraneko.newtab.light", "noraneko.newtab.cat")),
    "motionAndLink",
    "contrast",
    card(
      "tabs",
      own(
        "browser.tabs.insertAfterCurrent",
        "browser.tabs.insertRelatedAfterCurrent",
        "browser.tabs.selectOwnerOnClose",
        "browser.tabs.closeWindowWithLastTab",
      ),
      rest("tabs"),
    ),
    "keyboardShortcuts",
    "pageNavigation",
    "keyboardAndScrolling",
    "media",
    "searchShortcuts",
    "spellCheck",
    card("passwordSafety", some("passwords", "additionalProtectionsGroup")),
  ),
  chapter(
    "deep",
    "performance",
    "addressBarNavigation",
    "websiteLanguage",
    "applications",
    card("requests", some("permissions", "warnAddonInstall", "allowAppLinkRequests")),
    "httpsOnly",
    "dnsOverHttps",
    "browsingProtection",
    "nonTechnicalPrivacy",
    "dataCollection",
    "certificates",
    "networkProxy",
  ),
];

/** 前の並び(節)の名前で来たときの行き先。リンクや、開いたままのタブのために */
export const MOVED: Record<string, string> = {
  look: "first",
  search: "defaultEngine",
  lang: "browserLanguage",
  privacy: "cookiesAndSiteData",
  autofill: "savedPasswords",
  more: "deep",
};

export const cardId = (id: string) => `g-${id}`;
export const partsOf = (c: Card): FirefoxPart[] => c.parts.filter((p): p is FirefoxPart => "group" in p);
export const ownOf = (c: Card): string[] => c.parts.flatMap((p) => ("own" in p ? [p.own] : []));

const ALL = CHAPTERS.flatMap((c) => c.cards);
/** 置いてある group の名前全部 */
export const PLACED: string[] = [...new Set(ALL.flatMap((c) => partsOf(c).map((p) => p.group)))];
/** group ごとの、よその一枚が先に取った行。残り(rest)には出さない */
export const TAKEN: Record<string, string[]> = {};
for (const p of ALL.flatMap(partsOf)) if (p.rows) (TAKEN[p.group] ??= []).push(...p.rows);

/** その一枚がある章 */
export const chapterOf = (id: string): Chapter | undefined => CHAPTERS.find((c) => c.cards.some((k) => k.id === id));
