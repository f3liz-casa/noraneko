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
  { key: "browser.tabs.insertAfterCurrent", fallback: false, text: "settings.tabs.insertAfterCurrent" },
  { key: "browser.tabs.insertRelatedAfterCurrent", fallback: true, text: "settings.tabs.insertRelatedAfterCurrent" },
  { key: "browser.tabs.selectOwnerOnClose", fallback: true, text: "settings.tabs.selectOwnerOnClose" },
  { key: "browser.tabs.closeWindowWithLastTab", fallback: true, text: "settings.tabs.closeWindowWithLastTab" },
];

export const DOWNLOAD_PREFS: BoolPref[] = [
  { key: "noraneko.downloadbar.enable", fallback: false, text: "settings.downloads.bar" },
];

/** 内蔵の actor(xpi + JSWindowActor)。古い JSActor との二者択一。再起動で効く(docs/decisions/0007) */
export const ACTOR_PREFS: BoolPref[] = [
  { key: "noraneko.webext-actors.settings-bridge.enabled", fallback: true, text: "settings.actors.settingsBridge" },
  { key: "noraneko.webext-actors.about-preferences.enabled", fallback: true, text: "settings.actors.aboutPreferences" },
  { key: "noraneko.webext-actors.newtab.enabled", fallback: true, text: "settings.actors.newtab" },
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
