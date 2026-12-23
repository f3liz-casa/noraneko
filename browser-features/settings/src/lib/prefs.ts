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

/** タブ。Firefox の pref で、noraneko の tabbrowser も同じものを読む */
export const TAB_PREFS: BoolPref[] = [
  { key: "noraneko.desk.enabled", fallback: true, text: "settings.tabs.desk" },
  { key: "noraneko.trackpad.swipe-to-opener", fallback: true, text: "settings.tabs.swipe" },
  { key: "browser.tabs.insertAfterCurrent", fallback: false, text: "settings.tabs.insertAfterCurrent" },
  { key: "browser.tabs.insertRelatedAfterCurrent", fallback: true, text: "settings.tabs.insertRelatedAfterCurrent" },
  { key: "browser.tabs.selectOwnerOnClose", fallback: true, text: "settings.tabs.selectOwnerOnClose" },
  { key: "browser.tabs.closeWindowWithLastTab", fallback: true, text: "settings.tabs.closeWindowWithLastTab" },
];

export const DOWNLOAD_PREFS: BoolPref[] = [
  { key: "noraneko.downloadbar.enable", fallback: false, text: "settings.downloads.bar" },
];

/** 新しいタブの縁側。new tab の actor が読んで、ページに渡す */
export const NEWTAB_PREFS: BoolPref[] = [
  { key: "noraneko.newtab.light", fallback: true, text: "settings.newtab.light" },
  { key: "noraneko.newtab.cat", fallback: true, text: "settings.newtab.cat" },
];

/** 一つの bool pref を読んで書く。書いたあとは pref から読み直す(本当に入った値を見せる) */
export function useBoolPref(p: BoolPref): [boolean, (v: boolean) => void] {
  const [value, setValue] = useState(() => readBool(p.key, p.fallback));
  const set = (next: boolean) => {
    if (prefsApi) prefsApi.setBoolPref(p.key, next);
    setValue(prefsApi ? readBool(p.key, p.fallback) : next);
  };
  return [value, set];
}
