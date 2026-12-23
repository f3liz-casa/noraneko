// SPDX-License-Identifier: MPL-2.0
/** Shared by the TabbrowserCompat modules. */

/** Fire a bubbling CustomEvent on `target`. */
export function dispatch(target: EventTarget | null, name: string, detail?: any): void {
  if (!target) return;
  target.dispatchEvent(new CustomEvent(name, { bubbles: true, detail }));
}

/**
 * tab の permanentKey を browser のものに揃える。
 *
 * 162 から本家の tab.mjs は `get permanentKey() { return this.linkedBrowser?.permanentKey }` だけを持ち、
 * setter が無い(代入すると strict mode の TypeError で、tabbrowser の初期化がそこで止まる)。
 * その版では tab は browser から読むので、代入しなくても同じ値になる。setter の無い getter が
 * 見つかったときだけ代入を飛ばし、それより前の版(ただの property)では今までどおり代入する。
 */
export function setTabPermanentKey(tab: any, key: unknown): void {
  for (let o = tab; o; o = Object.getPrototypeOf(o)) {
    const d = Object.getOwnPropertyDescriptor(o, "permanentKey");
    if (!d) continue;
    if (d.get && !d.set) return; // 162 以降: browser から読む
    break;
  }
  tab.permanentKey = key;
}

/**
 * browser の音を止める。162 で `<browser>.mute()` は無くなり、本家は mediaController を直に呼ぶ。
 * 無い版で呼ぶと throw して、タブを閉じる・移すが途中で止まる。
 */
export function muteBrowser(browser: any, transientState?: boolean): void {
  if (typeof browser.mute === "function") browser.mute(transientState);
  else browser.browsingContext?.mediaController?.mute();
}

/**
 * カメラ・マイク・画面共有などの状態を置く。
 *
 * 162 の Firefox(権限パネル・webrtcUI・browser.js)は `<browser>` から読み、それより前はタブから読む。
 * 同じ物を両方に置けば、どちらの版でも一つの状態になる。
 */
export function setSharingState(tab: any, browser: any, state: any): void {
  tab._sharingState = state;
  browser._sharingState = state;
}
