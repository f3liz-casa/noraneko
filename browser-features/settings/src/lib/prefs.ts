// SPDX-License-Identifier: MPL-2.0
// 設定の一行ずつが読み書きする pref。名前・既定値・言葉の key を一か所に。
// どれも、この profile だけに効く。

import { useState } from "preact/hooks";
import { prefsApi, readBool } from "./privileged.ts";

export type BoolPref = {
  key: string;
  fallback: boolean;
  /** pages.json の key(.label と .desc がある) */
  text: string;
};

/** noraneko の言葉で出す行。どこに置くかは ../chapters.ts。猫のものも、Firefox の pref もある */
export const OWN_PREFS: BoolPref[] = [
  { key: "noraneko.desk.enabled", fallback: true, text: "settings.pref.desk" },
  { key: "noraneko.trackpad.swipe-to-opener", fallback: true, text: "settings.pref.swipe" },
  { key: "noraneko.downloadbar.enable", fallback: false, text: "settings.pref.bar" },
  { key: "noraneko.same.ask", fallback: true, text: "settings.pref.same" },
  // メニューの「設定」の行き先(chrome/features/settings-door)
  { key: "noraneko.settings.menu", fallback: true, text: "settings.pref.menu" },
  // 新しいタブの縁側。new tab の actor が読んで、ページに渡す
  { key: "noraneko.newtab.light", fallback: true, text: "settings.pref.light" },
  { key: "noraneko.newtab.cat", fallback: true, text: "settings.pref.cat" },
  // 動画の小窓(chrome/features/pip)
  { key: "noraneko.pip.enabled", fallback: true, text: "settings.pref.pip" },
  { key: "browser.tabs.insertAfterCurrent", fallback: false, text: "settings.pref.insertAfterCurrent" },
  { key: "browser.tabs.insertRelatedAfterCurrent", fallback: true, text: "settings.pref.insertRelatedAfterCurrent" },
  { key: "browser.tabs.selectOwnerOnClose", fallback: true, text: "settings.pref.selectOwnerOnClose" },
  { key: "browser.tabs.closeWindowWithLastTab", fallback: true, text: "settings.pref.closeWindowWithLastTab" },
  { key: "browser.translations.automaticallyPopup", fallback: false, text: "settings.pref.offerTranslation" },
];

export const ownPref = (key: string): BoolPref => OWN_PREFS.find((p) => p.key === key)!;

/** 一つの bool pref を読んで書く。書いたあとは pref から読み直す(本当に入った値を見せる) */
export function useBoolPref(p: BoolPref): [boolean, (v: boolean) => void] {
  const [value, setValue] = useState(() => readBool(p.key, p.fallback));
  const set = (next: boolean) => {
    if (prefsApi) prefsApi.setBoolPref(p.key, next);
    setValue(prefsApi ? readBool(p.key, p.fallback) : next);
  };
  return [value, set];
}
