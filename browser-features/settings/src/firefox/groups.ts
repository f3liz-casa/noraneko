// SPDX-License-Identifier: MPL-2.0
// noraneko の設定の並び。Firefox の設定は「どの節に、どの group を置くか」だけをここに書く。
//
// 中身(どの pref か、文言、見える条件)は Firefox 自身の config/*.mjs が持っている。
// noraneko はそれを写さずに、その場で読む(host.ts)。だから Firefox が版を上げて
// 設定の中身を変えても、ここは変えなくていい。変えるのは次の二つのときだけ:
//
//   新しい group が増えた      裏の「置き場の無い Firefox の設定」に名前が出る。
//                              節に足すか、HIDDEN に足す。どちらも一行
//   group の名前が変わった     裏の「見つからない group」に名前が出る。直す
//
// group の名前は about:preferences の config/*.mjs の registerGroups の key(162 で確かめた)。

export type SectionId =
  | "look"
  | "tabs"
  | "newtab"
  | "search"
  | "downloads"
  | "lang"
  | "privacy"
  | "autofill"
  | "containers";

export interface Section {
  id: SectionId;
  /** Firefox の group を、見せたい順に */
  groups: string[];
  /** ここに無いものを見に行く先(about:preferences#…) */
  pane: string;
}

// 使う人がよく触る順。noraneko 自身の pref は Settings.tsx が同じ節の頭に置く
export const SECTIONS: Section[] = [
  {
    id: "look",
    groups: ["appearance", "windowDensity", "browserTheme", "zoom", "fonts", "contrast", "motionAndLink", "keyboardAndScrolling"],
    pane: "general",
  },
  {
    id: "tabs",
    groups: ["browserLayout", "tabs", "pageNavigation", "keyboardShortcuts", "browsing", "media", "drm", "performance"],
    pane: "general",
  },
  { id: "newtab", groups: ["startupHome", "homepage"], pane: "home" },
  {
    id: "search",
    groups: ["defaultEngine", "searchSuggestions", "searchShortcuts", "addressBarNavigation", "firefoxSuggest"],
    pane: "search",
  },
  { id: "downloads", groups: ["downloads", "applications"], pane: "general" },
  { id: "lang", groups: ["browserLanguage", "websiteLanguage", "translations", "spellCheck"], pane: "general" },
  {
    id: "privacy",
    // 162 の about:preferences#privacy と、その下の「接続の安全」から、よく触るものを
    groups: [
      "etpStatus",
      "cookiesAndSiteData",
      "history",
      "httpsOnly",
      "dnsOverHttps",
      "browsingProtection",
      "nonTechnicalPrivacy",
      "permissions",
      "notificationsEntry",
      "dataCollection",
      "certificates",
      "networkProxy",
    ],
    pane: "privacy",
  },
  { id: "autofill", groups: ["passwords", "payments", "addresses", "personalInfo"], pane: "privacy-logins" },
  { id: "containers", groups: ["containers", "siteContainers"], pane: "containers" },
];

/**
 * 読み込んでも、あえて置かない group。裏の「置き場の無い」には出さない。
 * Mozilla の宣伝、アカウントと同期、更新(noraneko は About が持つ)、作り直し中の画面にだけ出る札など
 */
export const HIDDEN: string[] = [
  "moreFromMozillaPromo",
  "moreFromMozillaProducts",
  "recommendations",
  "newsletter",
  "support",
  "updates",
  "accountDisabled",
  "account",
  "sync",
  "importBrowserData",
  "profilePane",
  "profiles",
  "backup",
  "referrals",
  "securityPrivacyStatus",
  "securityPrivacyWarnings",
  "etpBanner",
  "browserIconEntry",
  "browserIconBasic",
  "browserIconBonus",
  "relatedSettings",
  "home",
  "defaultBrowserHome",
  "defaultBrowser",
  "controllingExtensionInfo",
  "ipprotection",
  "vpnSiteRules",
  // about:preferences では、節から押して入る下の頁。節にある入口から about:preferences の該当の頁へ行く
  "customHomepage",
  "etpAdvanced",
  "etpCustomize",
  "etpReset",
  "historyAdvanced",
  "dnsOverHttpsAdvanced",
  "privacyPanel",
  "connectionLink",
  "managePayments",
  "manageAddresses",
  "managePersonalInfo",
  "websiteNotifications",
  "translationsAutomaticTranslation",
  "translationsDownloadLanguages",
];

/**
 * about:preferences が読む config のうち、読まないもの。
 * 置かない group しか持たない module を読むと、Console に余計な失敗が出るだけなので
 */
export const SKIP_MODULES: string[] = [
  "moreFromMozilla.mjs",
  "firefoxLabs.mjs",
  "account-sync.mjs",
  "aiFeatures.mjs",
  "about-firefox.mjs",
  // Windows の taskbar の絵の切り替え。linux の runtime には、読みに行く CustomIconManager が無い
  "browser-icon.mjs",
];

/** 置き場所が決まっている group の名前全部 */
export const PLACED: string[] = SECTIONS.flatMap((s) => s.groups);
