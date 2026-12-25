// SPDX-License-Identifier: MPL-2.0
// 設定の並び。「何の設定か」ではなく「いつ触るか」で、四つの章に分ける(docs/decisions/0022)。
//
//   はじめに決める      一度決めたら、しばらく触らない
//   ときどき変える      使っているうちに、変えたくなる
//   こんなこともできる  知らなくても困らない
//   奥のほう            めったに触らない
//
// 章の中は、話題で並べる。話題の絵と順は、どの章でも同じ(TOPICS)。
// ロビー(Lobby.tsx)には、章の名前と、その章の顔になる四枚(faces)の名前だけが出る。
//
// 一枚は二とおり:
//   "zoom"             Firefox の group を丸ごと。見出しも Firefox のもの。言葉がむずかしければ、題だけを
//                      pages.json の settings.plain.<group> で替える(もとの名前でも、さがせる)
//   card("links", …)   noraneko が題を付けて(pages.json の settings.card.<id>)、行を集めた一枚。
//                      Firefox の行も、noraneko の行も、同じ紙に載る。誰が作ったかでは分けない
//
// Firefox の行を分けて置くときは some(group, 行…)。残りは rest(group) を置いた所に全部出るので、
// Firefox が行を増やしても、無くならない。group ごとに rest は一つ(test/firefox_test.ts が見る)。

export type ChapterId = "first" | "often" | "also" | "deep";

/** 話題と、その絵。絵は Firefox のもの(本体の見た目に付いていく)。並びは、章の中でもこの順 */
export const TOPICS = {
  look: "chrome://browser/skin/customize.svg",
  tabs: "chrome://browser/skin/tabs.svg",
  start: "chrome://browser/skin/home.svg",
  media: "chrome://browser/skin/device-tv.svg",
  hands: "chrome://global/skin/icons/cursor-arrow.svg",
  find: "chrome://global/skin/icons/search-glass.svg",
  words: "chrome://browser/skin/translations.svg",
  files: "chrome://browser/skin/downloads/downloads.svg",
  safe: "chrome://browser/skin/tracking-protection.svg",
  keep: "chrome://browser/skin/history.svg",
  speed: "chrome://global/skin/icons/performance.svg",
  net: "chrome://global/skin/icons/defaultFavicon.svg",
  here: "chrome://global/skin/icons/settings.svg",
};
export type TopicId = keyof typeof TOPICS;

/** Firefox の設定画面への入口と、着く頁(空なら、いちばん上) */
export const DOORS = { ai: "ai", sync: "sync", firefox: "" };
export type DoorId = keyof typeof DOORS;

/** 一枚に載せるもの。own は noraneko の行(lib/prefs.ts)、group は Firefox の group(rows が無ければ残り全部)、door は入口の行 */
export type Part = { own: string } | { group: string; rows?: string[] } | { door: DoorId };
export type FirefoxPart = Extract<Part, { group: string }>;

export interface Card {
  id: string;
  topic: TopicId;
  /** noraneko が題を付ける。false なら Firefox の見出しのまま */
  titled: boolean;
  parts: Part[];
}

export interface Chapter {
  id: ChapterId;
  /** ロビーの扉に名前を出す一枚。Firefox を読むのを待たずに出せるように、こちらの言葉の題があるものから */
  faces: string[];
  cards: Card[];
}

const own = (...keys: string[]): Part[] => keys.map((key) => ({ own: key }));
const doors = (...ids: DoorId[]): Part[] => ids.map((door) => ({ door }));
const some = (group: string, ...rows: string[]): Part[] => [{ group, rows }];
const rest = (group: string): Part[] => [{ group }];
type Sheet = Omit<Card, "topic">;
const card = (id: string, ...parts: Part[][]): Sheet => ({ id, titled: true, parts: parts.flat() });
const on = (topic: TopicId, ...cards: (string | Sheet)[]): Card[] =>
  cards.map((c) => ({ topic, ...(typeof c === "string" ? { id: c, titled: false, parts: rest(c) } : c) }));
const chapter = (id: ChapterId, faces: string[], ...cards: Card[][]): Chapter => ({ id, faces, cards: cards.flat() });

export const CHAPTERS: Chapter[] = [
  chapter(
    "first",
    ["appearance", "browserLayout", "defaultEngine", "downloads"],
    on("look", "appearance", "browserTheme", "windowDensity"),
    on("tabs", "browserLayout", card("links", some("tabs", "tabsOpening"))),
    on("start", "startupHome", "homepage"),
    on("find", "defaultEngine"),
    on("words", "browserLanguage"),
    on("files", card("downloads", rest("downloads"), own("noraneko.downloadbar.enable"))),
    on("safe", "etpStatus"),
    on("keep", card("passwords", rest("passwords")), card("devices", doors("sync"))),
    on("here", card("here", own("noraneko.settings.menu", "noraneko.same.ask"))),
  ),
  chapter(
    "often",
    ["zoom", "permissions", "cookiesAndSiteData", "savedPasswords"],
    on("look", "zoom", "fonts"),
    on("tabs", card("containers", some("tabs", "browserContainersbox"), rest("containers")), "siteContainers"),
    on("find", "searchSuggestions", "firefoxSuggest"),
    on("words", card("translations", own("browser.translations.automaticallyPopup"), rest("translations"))),
    on("safe", "permissions", "notificationsEntry"),
    on(
      "keep",
      "cookiesAndSiteData",
      "history",
      card("savedPasswords", some("passwords", "manageSavedPasswords")),
      "payments",
      "addresses",
      "personalInfo",
    ),
  ),
  chapter(
    "also",
    ["newtab", "tabs", "media", "searchShortcuts"],
    on("look", card("newtab", own("noraneko.newtab.light", "noraneko.newtab.cat")), "motionAndLink", "contrast"),
    on(
      "tabs",
      card(
        "tabs",
        own(
          "noraneko.desk.enabled",
          "noraneko.trackpad.swipe-to-opener",
          "browser.tabs.insertAfterCurrent",
          "browser.tabs.insertRelatedAfterCurrent",
          "browser.tabs.selectOwnerOnClose",
          "browser.tabs.closeWindowWithLastTab",
        ),
        rest("tabs"),
      ),
    ),
    on("media", { id: "media", titled: false, parts: [...rest("media"), ...own("noraneko.pip.enabled")] }),
    on("hands", "keyboardShortcuts", "pageNavigation", "keyboardAndScrolling"),
    on("find", "searchShortcuts"),
    on("words", "spellCheck"),
    on("safe", card("passwordSafety", some("passwords", "additionalProtectionsGroup"))),
  ),
  chapter(
    "deep",
    ["applications", "httpsOnly", "dataCollection", "networkProxy"],
    on("find", "addressBarNavigation"),
    on("words", "websiteLanguage"),
    on("files", "applications"),
    on(
      "safe",
      card("requests", some("permissions", "warnAddonInstall", "allowAppLinkRequests")),
      "httpsOnly",
      "browsingProtection",
      "nonTechnicalPrivacy",
      "dataCollection",
      "certificates",
    ),
    on("speed", "performance"),
    on("net", "dnsOverHttps", "networkProxy"),
    on("here", card("more", doors("ai", "firefox"))),
  ),
];

/** 前の並び(節)の名前で来たときの行き先。リンクや、開いたままのタブのために */
export const MOVED: Record<string, string> = {
  look: "first",
  search: "defaultEngine",
  lang: "browserLanguage",
  privacy: "cookiesAndSiteData",
  autofill: "savedPasswords",
  cat: "tabs",
};

export const cardId = (id: string) => `g-${id}`;
export const partsOf = (c: Card): FirefoxPart[] => c.parts.filter((p): p is FirefoxPart => "group" in p);
export const ownOf = (c: Card): string[] => c.parts.flatMap((p) => ("own" in p ? [p.own] : []));
export const doorsOf = (c: Card): DoorId[] => c.parts.flatMap((p) => ("door" in p ? [p.door] : []));

const ALL = CHAPTERS.flatMap((c) => c.cards);
/** 置いてある group の名前全部 */
export const PLACED: string[] = [...new Set(ALL.flatMap((c) => partsOf(c).map((p) => p.group)))];
/** group ごとの、よその一枚が先に取った行。残り(rest)には出さない */
export const TAKEN: Record<string, string[]> = {};
for (const p of ALL.flatMap(partsOf)) if (p.rows) (TAKEN[p.group] ??= []).push(...p.rows);

/** その一枚がある章 */
export const chapterOf = (id: string): Chapter | undefined => CHAPTERS.find((c) => c.cards.some((k) => k.id === id));
