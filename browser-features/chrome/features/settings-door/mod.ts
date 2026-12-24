// SPDX-License-Identifier: MPL-2.0

/**
 * メニューの「設定」の行き先。はじめは Firefox の設定画面のまま。本人が入れたときだけ、
 * noraneko の設定(about:nora:settings)を開く(docs/decisions/0023)。
 *
 * 「許可設定を開く」のように、場所を決めて来るものは、いつも Firefox へ。
 */

const win = window as any;
const PREF = "noraneko.settings.menu";
const URL = "about:nora:settings";

export function init(): void {
  Services.prefs.getDefaultBranch("").setBoolPref(PREF, false);
  const firefox = win.openPreferences;
  win.openPreferences = (pane?: string, extra?: unknown) => {
    if (pane || extra || !Services.prefs.getBoolPref(PREF, false)) return firefox(pane, extra);
    // もう開いていれば、そのタブへ(Firefox の設定と同じ)
    return win.switchToTabHavingURI(URL, true, { ignoreFragment: "whenComparing" });
  };
}

export function _metadata() {
  return { moduleName: "settings-door", dependencies: [], softDependencies: [] };
}
