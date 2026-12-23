// SPDX-License-Identifier: MPL-2.0
// Ported from tabbrowser.js L4163~L4632
// Section: Tab Deduplication — "how are duplicate tabs detected and removed?"

import type { TabbrowserCompat } from "../TabbrowserCompat.ts";

/** @augments TabbrowserCompat */
declare module "../TabbrowserCompat.ts" {
  interface TabbrowserCompat {
    getDuplicateTabsToClose(tab: MozTabbrowserTab): any[];
    getAllDuplicateTabsToClose(): any[];
    removeDuplicateTabs(tab: MozTabbrowserTab, options?: any): void;
    removeAllDuplicateTabs(): void;
    _removeDuplicateTabs(anchorElement: any, tabs: MozTabbrowserTab[], aCloseTabs: number, options?: any): void;
  }
}

export const methods = {
  /**
   * Returns all unpinned tabs that share the same URL and container as `tab`,
   * excluding `tab` itself. The same page in another container is another
   * account, not a duplicate.
   */
  // upstream: getDuplicateTabsToClose@580fcd95b0 FIREFOX_143_0_1_RELEASE
  getDuplicateTabsToClose(tab: MozTabbrowserTab): any[] {
    const uri = (tab as any).linkedBrowser?.currentURI;
    if (!uri) return [];

    return this.tabs.filter((t: any) => {
      if (t === tab || t.pinned || t.userContextId !== (tab as any).userContextId) return false;
      return t.linkedBrowser.currentURI.equals(uri);
    });
  },

  /**
   * Returns all unpinned duplicate tabs across the window, keeping only the
   * first-encountered tab for each URL and container.
   */
  // upstream: getAllDuplicateTabsToClose@05181e3111 FIREFOX_143_0_1_RELEASE
  getAllDuplicateTabsToClose(): any[] {
    const seenURIs = new Set();
    const duplicates: any[] = [];

    for (const tab of this.tabs) {
      if ((tab as any).pinned) continue;
      const uri = (tab as any).linkedBrowser?.currentURI;
      if (!uri) continue;
      const key = `${(tab as any).userContextId} ${uri.spec}`;
      if (seenURIs.has(key)) {
        duplicates.push(tab);
      } else {
        seenURIs.add(key);
      }
    }

    return duplicates;
  },

  /**
   * Closes all unpinned duplicate tabs that share the same URL as `tab`.
   */
  // upstream: removeDuplicateTabs@953d005894 FIREFOX_143_0_1_RELEASE
  removeDuplicateTabs(tab: MozTabbrowserTab, options?: any) {
    const duplicates = this.getDuplicateTabsToClose(tab);
    if (duplicates.length) {
      this.removeTabs(duplicates, options);
    }
  },

  /**
   * Closes all duplicate tabs across the window, keeping one tab per URL.
   */
  // upstream: removeAllDuplicateTabs@4f64465810 FIREFOX_143_0_1_RELEASE
  removeAllDuplicateTabs() {
    const duplicates = this.getAllDuplicateTabsToClose();
    if (duplicates.length) {
      this.removeTabs(duplicates);
    }
  },

  // upstream: _removeDuplicateTabs@d2721a7c80 FIREFOX_143_0_1_RELEASE
  _removeDuplicateTabs(anchorElement: any, tabs: MozTabbrowserTab[], aCloseTabs: number, options?: any) {
    if (!this.warnAboutClosingTabs(tabs.length, aCloseTabs)) {
      return;
    }
    this.removeTabs(tabs, options);
  },
} satisfies Partial<TabbrowserCompat> & ThisType<TabbrowserCompat>;
