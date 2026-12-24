// SPDX-License-Identifier: MPL-2.0
//
// ブラウザのほうから声をかけない。「新しい!使ってね!」の出どころを、この表の一か所で黙らせる。
//
// - 置くのは既定値(default branch)だけ。人が自分で変えた値は、いつもそちらが勝つ。
// - 機能は消さない。声だけを止める。使いはじめた人には、Firefox 自身の作りがそのまま出す
//   (AI の行は提供元を選んだら、アカウントの印はサインインしたら出る)。
// - 足す前に問うこと: それは頼まれて出すものか、頼まれずに出すものか。頼まれずに出すものだけをここに書く。
//   安全の知らせ(証明書、危ないページ、漏れたパスワード、更新)は声かけではないので、書かない。
//
// なぜ: docs/decisions/0012

/** unlisted: Firefox の既定値の表(firefox.js)に載っていない pref。無くても置く */
export type QuietPref = { pref: string; value: boolean; why: string; unlisted?: true };

export const QUIET: readonly QuietPref[] = [
  // 吹き出し・帯・点
  { pref: "browser.newtabpage.activity-stream.asrouter.userprefs.cfr.addons", value: false, why: "拡張のおすすめ" },
  { pref: "browser.newtabpage.activity-stream.asrouter.userprefs.cfr.features", value: false, why: "機能のおすすめ" },
  { pref: "messaging-system.askForFeedback", value: false, why: "感想のお願い" },
  { pref: "browser.aboutwelcome.enabled", value: false, why: "最初の案内の頁" },
  { pref: "browser.uitour.enabled", value: false, why: "サイトがブラウザの部品を指して案内する仕組み" },
  { pref: "browser.urlbar.suggest.trending", value: false, why: "アドレスバーを押しただけで出る、いま話題の検索" },
  { pref: "browser.translations.automaticallyPopup", value: false, why: "外国語の頁で、ひとりでに開く翻訳の一枚。アドレスバーの印と、いつも訳すと決めた言葉はそのまま" },
  { pref: "sidebar.verticalTabs.dragToPinPromo.dismissed", value: true, why: "縦のタブの上の、固定のしかたの札" },
  { pref: "browser.tabs.firefox-view.importHistory.dismissed", value: true, why: "履歴の一枚の、ほかのブラウザから取り込むお願い", unlisted: true },
  // ほかの製品
  { pref: "browser.preferences.moreFromMozilla", value: false, why: "設定の中の製品紹介" },
  { pref: "browser.vpn_promo.enabled", value: false, why: "VPN の紹介" },
  { pref: "browser.contentblocking.report.hide_vpn_banner", value: true, why: "保護の報告の中の VPN の帯" },
  { pref: "browser.promo.pin.enabled", value: false, why: "タスクバーに置くお願い" },
  { pref: "browser.promo.relay.enabled", value: false, why: "Relay の紹介" },
  { pref: "identity.fxaccounts.toolbar.pxiToolbarEnabled", value: false, why: "アカウントの板の中の製品紹介" },
  { pref: "identity.fxaccounts.toolbar.appMenuSignInPromo.dismissed", value: true, why: "メニューの上の、ログインのお願い", unlisted: true },
  // 使っている人にだけ出す(Firefox がもともと持っている切り替え)
  { pref: "browser.ml.chat.menu", value: false, why: "AI の行。提供元を選んだ人には出る" },
  { pref: "identity.fxaccounts.toolbar.defaultVisible", value: false, why: "アカウントの印。サインインした人には出る" },
  // 同じ中身を、本家が用意した短い並びで
  { pref: "browser.tabs.contextmenu.altstructure.enabled", value: true, why: "タブの右クリックの短い並び" },
];

/** 声かけの荷を配る口。中身は版ごとに変わるので、名前だけを持ち、enabled だけを落とす */
export const QUIET_PROVIDERS = ["onboarding", "cfr", "messaging-experiments"] as const;
const PROVIDER_BRANCH = "browser.newtabpage.activity-stream.asrouter.providers.";

/** 荷の口の設定(JSON の字)を、口を閉じた形にする。読めなければ null(触らない) */
export function closedProvider(json: string): string | null {
  try {
    const config = JSON.parse(json);
    return config && typeof config === "object" ? JSON.stringify({ ...config, enabled: false }) : null;
  } catch {
    return null;
  }
}

/** 最初の窓が開く前に一度だけ(NoranekoStartup)。この Firefox に無い pref は飛ばして、名前を返す */
export function applyQuiet(): string[] {
  const defaults = Services.prefs.getDefaultBranch("");
  const gone: string[] = [];
  for (const { pref, value, unlisted } of QUIET) {
    if (unlisted || defaults.getPrefType(pref) === Ci.nsIPrefBranch.PREF_BOOL) defaults.setBoolPref(pref, value);
    else gone.push(pref);
  }
  for (const name of QUIET_PROVIDERS) {
    const pref = PROVIDER_BRANCH + name;
    const closed = closedProvider(defaults.getStringPref(pref, ""));
    if (closed) defaults.setStringPref(pref, closed);
    else gone.push(pref);
  }
  return gone;
}
