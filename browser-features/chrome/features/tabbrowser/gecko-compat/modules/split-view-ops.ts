// SPDX-License-Identifier: MPL-2.0
// Ported from tabbrowser.js L3218~L3367
// Section: Split View Operations · Adjacent Tab Operations

import type { TabbrowserCompat } from "../TabbrowserCompat.ts";

const { BrowserWindowTracker } = ChromeUtils.importESModule(
  "resource:///modules/BrowserWindowTracker.sys.mjs",
) as any;

/** @augments TabbrowserCompat */
declare module "../TabbrowserCompat.ts" {
  interface TabbrowserCompat {
    addAdjacentNewTab(tab: MozTabbrowserTab): void;
    addAdjacentTab(adjacentTab: any, uriString: string, options?: any): any;
    isSplitViewWrapper(element: any): boolean;
    moveTabToSplitView(tab: MozTabbrowserTab, splitViewWrapper: any): void;
    moveSplitViewToExistingGroup(splitView: any, group: MozTabbrowserTabGroup, metricsContext?: any): void;
    showSplitViewPanels(tabs: MozTabbrowserTab[]): void;
    hideSplitViewPanels(tabs: MozTabbrowserTab[]): void;
    openSplitViewMenu(anchorElement: any): void;
    replaceTabWithWindow(tab: any, options?: any): any;
    replaceTabsWithWindow(contextTab: any, options?: any): any;
    replaceGroupWithWindow(group: MozTabbrowserTabGroup, options?: any): any;
    recordTabMetrics(action: string | undefined, metricsContext: any, options?: { tabCount?: number }): void;
    ungroupSplitView(splitView: any): void;
    createTabsForSessionRestore(
      restoreTabsLazily: boolean,
      selectTab: number,
      tabDataList: any[],
      tabGroupDataList: any[]
    ): any[];
  }
}

export const methods = {
  // ==========================================================================
  // Split View & Adjacent Tab Operations
  // tabbrowser.js L3218~L3367
  // noraneko extension — no direct tabbrowser.js equivalent
  // ==========================================================================

  /**
   * Opens a new blank tab immediately after `tab` in the tab strip.
   *
   * The new tab inherits the user-context ID and group of `tab` and receives
   * focus in the URL bar.
   */
  // upstream: addAdjacentNewTab@5ab49fa4ca FIREFOX_143_0_1_RELEASE
  addAdjacentNewTab(tab: MozTabbrowserTab) {
    Services.obs.notifyObservers(
      {
        wrappedJSObject: new Promise(resolve => {
          this.selectedTab = this.addTrustedTab("about:newtab", {
            tabIndex: (tab as any)._tPos + 1,
            userContextId: (tab as any).userContextId,
            tabGroup: (tab as any).group,
            focusUrlBar: true,
          });
          resolve(this.selectedBrowser);
        }),
      },
      "browser-open-newtab-start"
    );
  },

  /**
   * Opens `uriString` in a new tab placed immediately after `adjacentTab`.
   *
   * When `adjacentTab` belongs to a group and no explicit `options.tabGroup`
   * is provided, the tab is inserted after the last tab in that group.
   *
   * @returns The newly created tab.
   */
  addAdjacentTab(adjacentTab: MozTabbrowserTab, uriString: string, options: any = {}): any {
    // Insert tab after adjacent tab, or after its group if it's in one
    const tabIndex =
      !options.tabGroup && (adjacentTab as any).group
        ? (adjacentTab as any).group.tabs.at(-1)._tPos + 1
        : (adjacentTab as any)._tPos + 1;

    return this.addTab(uriString, {
      ...options,
      tabIndex,
    });
  },

  /**
   * Returns `true` if `element` is a `tab-split-view-wrapper` custom element.
   */
  isSplitViewWrapper(element: any): boolean {
    return element?.tagName === "tab-split-view-wrapper";
  },

  /**
   * Moves `tab` into the given split-view wrapper element.
   *
   * Pinned tabs and tabs already belonging to the same split view are
   * silently ignored.
   *
   * @throws When `tab` is not a recognised tab element.
   */
  moveTabToSplitView(tab: MozTabbrowserTab, splitViewWrapper: any) {
    if (!this.isTab(tab)) {
      throw new Error("Can only move a tab into a split view wrapper");
    }
    if ((tab as any).pinned) {
      return;
    }
    if (
      (tab as any).splitview &&
      (tab as any).splitview.splitViewId === splitViewWrapper.splitViewId
    ) {
      return;
    }

    this._handleTabMove(tab, () => splitViewWrapper.appendChild(tab));
    this.removeFromMultiSelectedTabs(tab);
    this.tabContainer._notifyBackgroundTab(tab);
  },

  /**
   * Moves an entire split-view wrapper into an existing tab group.
   *
   * @param metricsContext - Optional context object forwarded to the internal
   *                         move handler for telemetry purposes.
   * @throws When `splitView` is not a split-view wrapper element.
   */
  moveSplitViewToExistingGroup(splitView: any, group: any, metricsContext: any = null) {
    if (!this.isSplitViewWrapper(splitView)) {
      throw new Error("Can only move a split view into a tab group");
    }
    if (splitView.group && splitView.group.id === group.id) {
      return;
    }

    const splitViewTabs = splitView.tabs;
    this._handleTabMove(
      splitView,
      () => group.appendChild(splitView),
      metricsContext
    );
    for (const tab of splitViewTabs) {
      this.removeFromMultiSelectedTabs(tab);
      this.tabContainer._notifyBackgroundTab(tab);
    }
  },

  /**
   * Ensures each tab's browser panel is inserted and activates its docShell.
   *
   * Registers all panel IDs with the tabpanels element so they are rendered
   * side-by-side in split view.
   */
  showSplitViewPanels(tabs: MozTabbrowserTab[]) {
    const panels: string[] = [];
    for (const tab of tabs) {
      this._insertBrowser(tab, false);
      this._insertSplitViewFooter(tab);
      const browser = (tab as any).linkedBrowser;
      if (browser) {
        browser.docShellIsActive = true;
      }
      panels.push((tab as any).linkedPanel);
    }
    this.tabpanels.splitViewPanels = panels;
  },

  /**
   * Removes each tab's panel from the split-view rendering list.
   */
  hideSplitViewPanels(tabs: MozTabbrowserTab[]) {
    for (const tab of tabs) {
      const tabpanels = this.window.document.getElementById("tabbrowser-tabpanels");
      (tabpanels as any)?.removePanelFromSplitView?.((tab as any).linkedPanel);
    }
  },

  /**
   * Opens the split-view context menu anchored to `anchorElement`.
   */
  openSplitViewMenu(anchorElement: any) {
    const menu = this.window.document.getElementById("split-view-menu") as XULPopupElement | null;
    menu!.openPopup(anchorElement, "after_start");
  },

  /**
   * Move a tab (or a whole group) to a new browser window. Does nothing when
   * it is the only tab here, unless `replaceLastTab` asks for a new tab first.
   *
   * The new window gets the element as its first argument and adopts it by
   * itself before its first paint (gBrowserInit.getTabToAdopt), through
   * swapBrowsersAndCloseOther / adoptTabGroup of the gBrowser over there.
   * The other options become window features (screenX, suppressanimation...).
   *
   * Not ported: handing over the whole split view of a tab (adoptSplitView).
   *
   * @returns The new `Window`, or `null` when there was nothing to move.
   */
  // upstream: replaceTabWithWindow@e05472bb7d FIREFOX_143_0_1_RELEASE
  replaceTabWithWindow(
    tab: any,
    { replaceLastTab = false, metricsContext: _metricsContext, ...features }: any = {},
  ): any {
    const win = this.window as any;
    if (this.tabs.length == 1) {
      if (!replaceLastTab) return null;
      this.addTrustedTab(win.BROWSER_NEW_TAB_URL);
    }

    // Play the tab closing animation to give immediate feedback while
    // waiting for the new window to appear.
    if (!win.gReduceMotion && this.isTab(tab)) {
      tab.style.maxWidth = ""; // ensure that fade-out transition happens
      tab.removeAttribute("fadein");
    }

    // tell a new window to take the "dropped" tab
    const args = Cc["@mozilla.org/array;1"].createInstance(Ci.nsIMutableArray) as any;
    args.appendElement(tab);
    return BrowserWindowTracker.openWindow({
      private: PrivateBrowsingUtils.isWindowPrivate(win),
      features: Object.entries(features).map(([key, value]) => `${key}=${value}`).join(","),
      openerWindow: win,
      args,
    });
  },

  /**
   * Move `contextTab`, or every selected tab when it is one of several, to a
   * new window. Does nothing when no tab would be left here.
   *
   * @returns The new `Window`, or `null` when there was nothing to move.
   */
  // upstream: replaceTabsWithWindow@354f106a94 FIREFOX_143_0_1_RELEASE
  replaceTabsWithWindow(contextTab: any, options: any = {}): any {
    if (this.isTabGroupLabel(contextTab)) {
      return this.replaceTabWithWindow(contextTab, options);
    }

    const tabs: any[] = contextTab.multiselected ? this.selectedTabs : [contextTab];
    if (this.tabs.length == tabs.length) {
      return null;
    }

    // METRIC_ACTION is newer than 143; recordTabMetrics ignores an unknown action.
    this.recordTabMetrics(this.TabMetrics.METRIC_ACTION?.DETACH, options.metricsContext, {
      tabCount: tabs.length,
    });

    if (tabs.length == 1) {
      return this.replaceTabWithWindow(tabs[0], options);
    }

    // Play the closing animation for all selected tabs to give
    // immediate feedback while waiting for the new window to appear.
    if (!(this.window as any).gReduceMotion) {
      for (const tab of tabs) {
        tab.style.maxWidth = ""; // ensure that fade-out transition happens
        tab.removeAttribute("fadein");
      }
    }

    // Create a new window and make it adopt the tabs, preserving their relative order.
    // The initial tab of the new window will be selected, so it should adopt the
    // selected tab of the original window, if applicable, or else the first moving tab.
    // This avoids tab-switches in the new window, preserving tab laziness.
    // However, to avoid multiple tab-switches in the original window, the other tabs
    // should be adopted before the selected one.
    const selectedTab = tabs.includes(this.selectedTab) ? this.selectedTab : tabs[0];
    const win = this.replaceTabWithWindow(selectedTab, options);
    win.addEventListener(
      "before-initial-tab-adopted",
      () => {
        let tabIndex = 0;
        for (const tab of tabs) {
          if (tab !== selectedTab && !win.gBrowser.adoptTab(tab, { tabIndex })) {
            // The adoption failed. Restore "fadein" and don't increase the index.
            tab.setAttribute("fadein", "true");
            continue;
          }
          ++tabIndex;
        }
        // Restore tab selection
        const winVisibleTabs = win.gBrowser.visibleTabs;
        win.gBrowser.addRangeToMultiSelectedTabs(winVisibleTabs[0], winVisibleTabs.at(-1));
        win.gBrowser.lockClearMultiSelectionOnce();
      },
      { once: true },
    );
    return win;
  },

  /** Move a whole group to a new window; it keeps its id, name and color. */
  // upstream: replaceGroupWithWindow@be9b539537 FIREFOX_143_0_1_RELEASE
  replaceGroupWithWindow(group: MozTabbrowserTabGroup, { metricsContext }: any = {}): any {
    this.recordTabMetrics(this.TabMetrics.METRIC_ACTION?.DETACH, metricsContext, {
      tabCount: group.tabs.length,
    });
    return this.replaceTabWithWindow(group);
  },

  /**
   * Count a tab action the user took (moved to a window, dropped on another).
   * Firefox's own drag and drop calls this too, right before it adopts tabs.
   */
  recordTabMetrics(
    action: string | undefined,
    metricsContext: any,
    options: { tabCount?: number } = {},
  ): void {
    // We only report user triggered events and not decomposed events.
    if (!action || !metricsContext?.isUserTriggered || metricsContext.isDecomposed) {
      return;
    }
    const tabCount = options.tabCount ?? this.selectedTabs.length;
    const { tab } = Glean as any;
    tab.actions[action].add(1);
    tab.tabCount[action].add(tabCount);
    tab.interaction.record({
      action,
      source: metricsContext.telemetrySource,
      tab_count: tabCount,
      layout: this.tabContainer.verticalMode ? "vertical" : "horizontal",
    });
  },

  /**
   * Removes `tab` from its tab group and fires a `TabUngrouped` event.
   *
   * Does nothing if the tab is not currently in a group.
   */

  /**
   * Removes every tab in `splitView` from its tab group.
   *
   * Does nothing if `splitView` is not a split-view wrapper element.
   */
  ungroupSplitView(splitView: MozSplitView) {
    // Remove split view from its group
    if (!this.isSplitViewWrapper(splitView)) return;
    const tabs = splitView.tabs;
    for (const tab of tabs) {
      this.ungroupTab(tab);
    }
  },

  /**
   * Recreates a set of tabs from session-restore data.
   *
   * Builds tabs and tab-group DOM fragments in a single batch to minimise
   * reflows, then selects the appropriate tab.
   *
   * @param restoreTabsLazily - When `true`, non-selected non-pinned tabs are
   *                            created with lazy browsers.
   * @param selectTab         - 1-based index of the tab to select after restore.
   * @param tabDataList       - Serialised tab state objects from SessionStore.
   * @param tabGroupDataList  - Serialised tab-group state objects from SessionStore.
   * @returns Array of created (or reused) tab elements in restore order.
   */
  // upstream: createTabsForSessionRestore@27d532f24c FIREFOX_143_0_1_RELEASE
  createTabsForSessionRestore(
    restoreTabsLazily: boolean,
    selectTab: number,
    tabDataList: any[],
    tabGroupDataList: any[]
  ): any[] {
    const tabs: any[] = [];
    const tabsFragment = this.window.document.createDocumentFragment();
    let tabToSelect: any = null;
    const hiddenTabs = new Map();
    const tabGroupWorkingData = new Map();

    // Create tab group fragments
    for (const tabGroupData of tabGroupDataList) {
      tabGroupWorkingData.set(tabGroupData.id, {
        stateData: tabGroupData,
        node: undefined,
        containingTabsFragment: this.window.document.createDocumentFragment(),
      });
    }

    // Create tabs
    for (let i = 0; i < tabDataList.length; i++) {
      const tabData = tabDataList[i];
      const userContextId = tabData.userContextId;
      const select = i === selectTab - 1;
      let tab: any;
      let tabWasReused = false;

      // Reuse selected tab if possible
      if (
        select &&
        (this.selectedTab as any).userContextId === userContextId &&
        !SessionStore.isTabRestoring(this.selectedTab) &&
        !this.tabContainer.verticalMode
      ) {
        tabWasReused = true;
        tab = this.selectedTab;
        if (!tabData.pinned) {
          this.unpinTab(tab);
        } else {
          this.pinTab(tab);
        }
      }

      // Add new tab if needed
      if (!tab) {
        const createLazyBrowser = restoreTabsLazily && !select && !tabData.pinned;
        let url = "about:blank";
        if (tabData.entries?.length) {
          const activeIndex = Math.min(
            Math.max((tabData.index || tabData.entries.length) - 1, 0),
            tabData.entries.length - 1
          );
          url = tabData.entries[activeIndex].url;
        }

        const preferredRemoteType = ChromeUtils.predictRemoteTypeForURI(url, {
          window: this.window,
          userContextId,
        });

        tab = this.addTrustedTab(createLazyBrowser ? url : "about:blank", {
          createLazyBrowser,
          skipAnimation: true,
          noInitialLabel: true,
          userContextId,
          skipBackgroundNotify: true,
          bulkOrderedOpen: true,
          insertTab: false,
          skipLoad: true,
          preferredRemoteType,
        });

        if (select) {
          tabToSelect = tab;
        }
      }

      tabs.push(tab);

      // Handle pinned tabs
      if (tabData.pinned) {
        this.pinTab(tab);
        this._fireTabOpen(tab, {});
      } else if (tabData.groupId) {
        // Handle grouped tabs
        const tabGroup = tabGroupWorkingData.get(tabData.groupId);
        if (tabGroup) {
          tabGroup.containingTabsFragment.appendChild(tab);
          if (!tabGroup.node) {
            tabGroup.node = this._createTabGroup(
              tabGroup.stateData.id,
              tabGroup.stateData.color,
              tabGroup.stateData.collapsed,
              tabGroup.stateData.name
            );
            tabsFragment.appendChild(tabGroup.node);
          }
        }
      } else {
        if ((tab as any).hidden) {
          (tab as any).hidden = true;
          hiddenTabs.set(tab, tabData.extData?.hiddenBy);
        }
        tabsFragment.appendChild(tab);
      }

      tab.initialize();
    }

    // Put in the top-level tabs and the (still empty) groups at once, then the
    // grouped tabs: a <tab-group> takes tabs only once it is connected.
    this.tabContainer.appendChild(tabsFragment);
    for (const { node, containingTabsFragment } of tabGroupWorkingData.values()) {
      node?.appendChild(containingTabsFragment);
    }

    for (const [tab, hiddenBy] of hiddenTabs) {
      const evt = this.window.document.createEvent("Events");
      evt.initEvent("TabHide", true, false);
      tab.dispatchEvent(evt);
      if (hiddenBy) SessionStore.setCustomTabValue(tab, "hiddenBy", hiddenBy);
    }

    // The tabs went in as one fragment, past every method that clears the
    // strip's cached lists.
    this.tabContainer._invalidateCachedTabs();

    // We need to wait until after all tabs have been appended to the DOM
    // to remove the old selected tab.
    if (tabToSelect) {
      const leftoverTab = this.selectedTab;
      this.selectedTab = tabToSelect;
      this.removeTab(leftoverTab);
    }

    if (tabs.length > 1 || !tabs[0]?.selected) {
      this._updateTabsAfterInsert();
      (this.window as any).TabBarVisibility.update();

      for (const tab of tabs) {
        // If tabToSelect is a tab, we didn't reuse the selected tab.
        if (!tabToSelect && tab.selected) continue;
        // Pinned tabs have had theirs above.
        if (!tab.pinned) this._fireTabOpen(tab, {});
        if (tab.linkedPanel) {
          tab.dispatchEvent(new CustomEvent("TabBrowserInserted", {
            bubbles: true,
            detail: { insertedOnTabCreation: true },
          }));
        }
      }
    }

    return tabs;
  },
} satisfies Partial<TabbrowserCompat> & ThisType<TabbrowserCompat>;
