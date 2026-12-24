// SPDX-License-Identifier: MPL-2.0

/**
 * Per-window entry point, registered in chrome.manifest as
 *
 *   category browser-window-domcontentloaded
 *     resource://noraneko/modules/NoranekoWindow.sys.mjs NoranekoWindow.onDOMContentLoaded
 *
 * Firefox's browser-init.js calls this right after `gBrowser` is created and
 * before the rest of window startup (see browser/docs/BrowserStartup.md).
 * We load the chrome bundle into the window and hand off to its start().
 *
 * In Troubleshoot Mode nothing is loaded: when Firefox is started to find out
 * what is wrong, noraneko sleeps too (docs/decisions/0021).
 */

const CORE_URL = "chrome://noraneko/content/core.js";

type BrowserWindow = Window & { noraneko?: { start(): Promise<void> } };

async function wake(window: BrowserWindow): Promise<void> {
  Services.scriptloader.loadSubScript(CORE_URL, window);
  await window.noraneko!.start();
}

export const NoranekoWindow = {
  onDOMContentLoaded(window: BrowserWindow): void {
    const awake = Services.appinfo.inSafeMode ? Promise.resolve() : wake(window);
    awake.catch((e: unknown) => console.error("[noraneko] start failed:", e));
    // 機能が起きても転んでも寝ていても、しまったタブには手が届くように
    ChromeUtils.importESModule("resource://noraneko/modules/DeskKeeper.sys.mjs").mindDesk(window, awake);
  },
};
