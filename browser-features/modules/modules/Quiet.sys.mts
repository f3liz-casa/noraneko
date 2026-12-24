// SPDX-License-Identifier: MPL-2.0
//
// ブラウザのほうから声をかけない。「新しい!使ってね!」の出どころを、この表の一か所で黙らせる。
// AI の機能を、頼まれるまで切っておく表(AI_OFF)も、同じ置きかたなので、ここに。
//
// - 置くのは既定値(default branch)だけ。人が自分で変えた値は、いつもそちらが勝つ。
// - 機能は消さない。声だけを止める。使いはじめた人には、Firefox 自身の作りがそのまま出す
//   (AI の行は提供元を選んだら、アカウントの印はサインインしたら出る)。
// - 足す前に問うこと: それは頼まれて出すものか、頼まれずに出すものか。頼まれずに出すものだけをここに書く。
//   安全の知らせ(証明書、危ないページ、漏れたパスワード、更新)は声かけではないので、書かない。
//
// なぜ: docs/decisions/0012、0024

/** unlisted: Firefox の既定値の表(firefox.js)に載っていない pref。無くても置く */
export type QuietPref = { pref: string; value: boolean | string; why: string; unlisted?: true };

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

/**
 * はじめから切っておくもの: AI の機能。翻訳だけは残す(docs/decisions/0024)。
 *
 * 大もとの一つを切ると、「決めていない」ものはそれに従う。画面に出るかどうかを別の pref で決めているものは、
 * それも切る。人が Firefox の設定画面で入れ直せば、下の pref も Firefox が入れ直す。
 * AI ではないもの(PDF の絵に自分で付ける説明、リンク先のプレビュー)は、切らない。
 */
export const AI_OFF: readonly QuietPref[] = [
  { pref: "browser.ai.control.default", value: "blocked", why: "大もと。スマートウィンドウ、要点、音声の書き起こし、作る部品は、これに従う" },
  { pref: "browser.ai.control.translations", value: "available", why: "翻訳は残す。端末の中で訳すので、頁の中身はよそへ行かない" },
  { pref: "browser.ml.chat.enabled", value: false, why: "サイドバーのチャット" },
  { pref: "browser.ml.chat.page", value: false, why: "頁の要約の入口" },
  { pref: "browser.tabs.groups.smart.userEnabled", value: false, why: "タブグループの名前と仲間の提案" },
  { pref: "pdfjs.enableGuessAltText", value: false, why: "PDF に足した絵の説明を、代わりに書く" },
  { pref: "pdfjs.enableAltTextModelDownload", value: false, why: "その模型を落としてくる" },
  { pref: "extensions.ml.enabled", value: false, why: "拡張機能が、端末の中の模型を使う試み" },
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
  for (const { pref, value, unlisted } of [...QUIET, ...AI_OFF]) {
    const kind = typeof value === "string" ? Ci.nsIPrefBranch.PREF_STRING : Ci.nsIPrefBranch.PREF_BOOL;
    if (!unlisted && defaults.getPrefType(pref) !== kind) gone.push(pref);
    else if (typeof value === "string") defaults.setStringPref(pref, value);
    else defaults.setBoolPref(pref, value);
  }
  for (const name of QUIET_PROVIDERS) {
    const pref = PROVIDER_BRANCH + name;
    const closed = closedProvider(defaults.getStringPref(pref, ""));
    if (closed) defaults.setStringPref(pref, closed);
    else gone.push(pref);
  }
  return gone;
}
