// SPDX-License-Identifier: MPL-2.0
// Firefox の設定のうち、出さないもの。出すものの並びは ../chapters.ts。
//
// 中身(どの pref か、文言、見える条件)は Firefox 自身の config/*.mjs が持っている。
// noraneko はそれを写さずに、その場で読む(host.ts)。だから Firefox が版を上げて
// 設定の中身を変えても、ここは変えなくていい。変えるのは次の二つのときだけ:
//
//   新しい group が増えた          裏の「置き場の無い Firefox の設定」に名前が出る。
//                                  chapters.ts に置くか、HIDDEN に足す。どちらも一行
//   group や行の名前が変わった     裏の「見つからないもの」に名前が出る。直す
//
// group の名前は about:preferences の config/*.mjs の registerGroups の key(162 で確かめた)。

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
  // 作り直す前の画面の一枚。中の行は、どれも media と pageNavigation にある
  "browsing",
  "drm",
];

/** 置いた group の中で、出さない行 */
export const HIDDEN_ROWS: string[] = [
  // 訳では「ページ全体の翻訳を使用する」だが、決めるのは「ひとりでに開くか」だけ。noraneko の言葉で出し直している
  "offerTranslations",
  // コンテナーの一枚から、about:preferences の同じ一枚へ行くボタン
  "browserContainersSettings",
];

/**
 * 送る部分を組み立てで切ってある Firefox では、出さない行。入れても切っても、何も送らないので。
 * 技術データと対話データ、毎日の使用頻度、その送信を止めたという札。
 * クラッシュレポートの行は、送る部分が無ければ Firefox が自分で隠す
 */
export const UNSENT_ROWS: string[] = ["submitHealthReportBox", "submitUsagePingBox", "telemetryContainer"];

/** 絵だけを描き直したもの(public/)。Firefox の絵は二枚で大きさの割りつけが違い、タブがどこか読みとりにくい */
export const DRAWN: Record<string, string> = {
  browserLayoutHorizontalTabs: "chrome://noraneko-settings/content/tabs-across.svg",
  browserLayoutVerticalTabs: "chrome://noraneko-settings/content/tabs-down.svg",
};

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
