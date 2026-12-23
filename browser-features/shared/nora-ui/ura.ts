// SPDX-License-Identifier: MPL-2.0
// 「裏を見る」。押すと、どの頁でも pref の名前と、開発者向けのまとまりが出る(tokens.ts の .nu-key / .nu-ura-only)。
// 覚えておく場所は pref noraneko.pages.ura。一つの頁で押せば、開いている他の頁も揃う。
// 特権の無い頁や vite の単体表示では localStorage に。

import { useEffect, useState } from "preact/hooks";

declare const Services: any;

export const URA_PREF = "noraneko.pages.ura";
const prefs = (() => {
  try {
    return typeof Services !== "undefined" ? Services.prefs : null;
  } catch {
    return null;
  }
})();

export function readUra(): boolean {
  if (prefs) return prefs.getBoolPref(URA_PREF, false);
  try {
    return localStorage.getItem(URA_PREF) === "1";
  } catch {
    return false;
  }
}

export function writeUra(on: boolean): void {
  if (prefs) prefs.setBoolPref(URA_PREF, on);
  else {
    try {
      localStorage.setItem(URA_PREF, on ? "1" : "0");
    } catch {
      // 覚えられなくても、この頁の中では効く
    }
  }
  applyUra(on);
}

export function applyUra(on: boolean): void {
  if (on) document.documentElement.dataset.ura = "on";
  else delete document.documentElement.dataset.ura;
}

export function useUra(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(readUra);
  useEffect(() => {
    applyUra(on);
  }, [on]);
  useEffect(() => {
    if (!prefs) return;
    const observer = { observe: () => setOn(readUra()) };
    prefs.addObserver(URA_PREF, observer);
    return () => prefs.removeObserver(URA_PREF, observer);
  }, []);
  return [on, (v) => { writeUra(v); setOn(v); }];
}
