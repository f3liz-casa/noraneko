// SPDX-License-Identifier: MPL-2.0
// Ported from tabbrowser.js L872~L1053, L1784~L2153, L2307~L3217, L3368~L3704, L6461~L7019, L7805~L7877
// Section: Internal URI/Load · Tab Move/Position · Group/SplitView · Tab State · Utility

import type { TabbrowserCompat } from "../TabbrowserCompat.ts";
import { dispatch } from "../compat-helpers.ts";

declare const PlacesUIUtils: any;
declare const LOAD_FLAGS_NONE: number;
declare const LOAD_FLAGS_ALLOW_THIRD_PARTY_FIXUP: number;
declare const LOAD_FLAGS_FIXUP_SCHEME_TYPOS: number;

/** @augments TabbrowserCompat */
declare module "../TabbrowserCompat.ts" {
  interface TabbrowserCompat {
    observe(subject: any, topic: string): void;
    _handleKeyDownEvent(event: KeyboardEvent): void;
    _handleKeyPressEvent(event: KeyboardEvent): void;
    tabLocalization: any;
    // Methods — Internal URI/Load
    loadTabs(uris: string[], options?: any): void;
    _kickOffBrowserLoad(browser: XULBrowserElement, options: any): void;
    _getTriggeringPrincipalFromHistory(browser: XULBrowserElement): any;
    _maybeRequestReplyFromRemoteContent(event: KeyboardEvent): boolean;
    // Internal tab ops
    _insertTabAtIndex(tab: any, options?: any): void;
    _tabAttrModified(tab: MozTabbrowserTab, changed: string[]): void;
    _updateTabsAfterInsert(options?: any): void;
    _updateTabBarForPinnedTabs(): void;
    _notifyOnTabMove(tab: MozTabbrowserTab, previousTabState: any, currentTabState: any, metricsContext?: any): void;
    _getTabMoveState(tab: MozTabbrowserTab): any;
    _handleTabMove(element: any, moveCallback: () => void, metricsContext?: any): void;
    handleTabMove(element: any, moveCallback: () => void, options?: { metricsContext?: any }): void;
    _moveTabNextTo(element: any, targetElement: any, moveBefore?: boolean, metricsContext?: any): void;
    _isLastTabInWindow(tab: MozTabbrowserTab): boolean;
    _isFirstOrLastInTabGroup(tab: MozTabbrowserTab): boolean;
    _elementIndexToTabIndex(elementIndex: number): number;
    // Group/split view
    _createTabSplitView(options?: any): any;
    _insertSplitViewFooter(tab: MozTabbrowserTab): void;
    ungroupSplitView(splitView: any): void;
    moveSplitViewToExistingGroup(splitView: any, group: MozTabbrowserTabGroup): void;
    openSplitViewMenu(event: Event): void;
    showSplitViewPanels(splitView: any): void;
    // Tab state/event
    _fireTabOpen(tab: MozTabbrowserTab, eventDetail?: any): void;
    _beginRemoveTab(tab: MozTabbrowserTab, options?: any): any;
    _endRemoveTab(tab: MozTabbrowserTab, options?: any): void;
    _blurTab(tab: MozTabbrowserTab): void;
    _avoidSingleSelectedTab(tab: MozTabbrowserTab): void;
    _adjustFocusBeforeTabSwitch(tab: MozTabbrowserTab, newTab: any): void;
    _adjustFocusAfterTabSwitch(newTab: any): void;
    _moveTabsNextTo(elements: any[], targetElement: any, moveBefore?: boolean, metricsContext?: any): void;
    // Utility
    _notifyPinnedStatus(tab: MozTabbrowserTab, options?: any): void;
    _metricsContextOf(options?: any): { isUserTriggered: boolean; telemetrySource: string };
    _separateWholeGroups(tabs: MozTabbrowserTab[]): [any[], MozTabbrowserTab[]];
  }
}

export const methods = {
  // ==========================================================================
  // Internal Tab Move & Position Methods
  // tabbrowser.js L6461~L7019
  // ==========================================================================

  /** 本家の公開名(tabsplitview.mjs が呼ぶ)。本家は第三引数を `{ metricsContext }` で受ける。 */
  handleTabMove(element: any, moveActionCallback: () => void, { metricsContext }: { metricsContext?: any } = {}): void {
    this._handleTabMove(element, moveActionCallback, metricsContext);
  },

  /** Run `moveActionCallback`, then renumber, refocus, and tell everyone (TabMove / TabGroupMoved). */
  _handleTabMove(element: any, moveActionCallback: () => void, metricsContext?: any): void {
    let tabs: any[];
    if (this.isTab(element)) {
      tabs = [element];
    } else if (this.isTabGroup(element)) {
      tabs = element.tabs;
    } else {
      throw new Error("Can only move a tab or tab group within the tab bar");
    }

    const wasFocused = this.window.document.activeElement == this.selectedTab;
    const previousTabStates = tabs.map((tab) => this._getTabMoveState(tab));

    moveActionCallback();

    // Clear tabs cache after moving nodes because the order of tabs may have
    // changed.
    this.tabContainer._invalidateCachedTabs();
    this._lastRelatedTabMap = new WeakMap();
    this._updateTabsAfterInsert();

    if (wasFocused) {
      this.selectedTab.focus();
    }

    // When a tab group with multiple tabs is moved forwards, emit TabMove in
    // the reverse order, so that the index in previousTabState values are
    // still accurate until the event is dispatched. If we were to start with
    // the front tab, then logically that tab moves, and all following tabs
    // would shift, which would invalidate the index in previousTabState.
    const reverseEvents = tabs.length > 1 && tabs[0]._tPos > previousTabStates[0].tabIndex;

    for (let i = 0; i < tabs.length; i++) {
      const ii = reverseEvents ? tabs.length - i - 1 : i;
      const tab = tabs[ii];
      if (tab.selected) {
        this.tabContainer._handleTabSelect(true);
      }

      const currentTabState = this._getTabMoveState(tab);
      this._notifyOnTabMove(tab, previousTabStates[ii], currentTabState, metricsContext);
    }

    const currentFirst = this._getTabMoveState(tabs[0]);
    if (this.isTabGroup(element) && previousTabStates[0].tabIndex != currentFirst.tabIndex) {
      const event = new CustomEvent("TabGroupMoved", { bubbles: true });
      element.dispatchEvent(event);
    }
  },

  _getTabMoveState(tab: MozTabbrowserTab): any {
    if (!this.isTab(tab)) {
      return undefined;
    }

    const state: any = {
      tabIndex: (tab as any)._tPos,
    };
    if ((tab as any).visible) {
      state.elementIndex = (tab as any).elementIndex;
    }
    if ((tab as any).group) {
      state.tabGroupId = (tab as any).group.id;
    }
    return state;
  },

  _notifyOnTabMove(tab: MozTabbrowserTab, previousTabState: any, currentTabState: any, metricsContext?: any): void {
    if (!this.isTab(tab) || !previousTabState || !currentTabState) {
      return;
    }

    const changedPosition = previousTabState.tabIndex != currentTabState.tabIndex;
    const changedTabGroup = previousTabState.tabGroupId != currentTabState.tabGroupId;

    if (changedPosition || changedTabGroup) {
      tab.dispatchEvent(
        new CustomEvent("TabMove", {
          bubbles: true,
          detail: {
            previousTabState,
            currentTabState,
            isUserTriggered: metricsContext?.isUserTriggered ?? false,
            telemetrySource: metricsContext?.telemetrySource ?? this.TabMetrics.METRIC_SOURCE.UNKNOWN,
            metricsContext: this._metricsContextOf({ metricsContext }),
          },
        }),
      );
    }
  },

  _moveTabNextTo(element: any, targetElement: any, moveBefore = false, metricsContext?: any): void {
    if (this.isTabGroupLabel(targetElement)) {
      targetElement = targetElement.group;
      if (!moveBefore && !targetElement.collapsed) {
        // Right after the tab group label = before the first tab in the tab group
        targetElement = targetElement.tabs[0];
        moveBefore = true;
      }
    }
    if (this.isTabGroupLabel(element)) {
      element = element.group;
      if (targetElement?.group) {
        targetElement = targetElement.group;
      }
    }

    // Don't allow mixing pinned and unpinned tabs.
    if (element.pinned && !targetElement?.pinned) {
      targetElement = this.tabs[this.pinnedTabCount - 1];
      moveBefore = false;
    } else if (!element.pinned && targetElement && targetElement.pinned) {
      // If the caller asks to move an unpinned element next to a pinned
      // tab, move the unpinned element to be the first unpinned element
      // in the tab strip. Potential scenarios:
      // 1. Moving an unpinned tab and the first unpinned tab is ungrouped:
      //    move the unpinned tab right before the first unpinned tab.
      // 2. Moving an unpinned tab and the first unpinned tab is grouped:
      //    move the unpinned tab right before the tab group.
      // 3. Moving a tab group and the first unpinned tab is ungrouped:
      //    move the tab group right before the first unpinned tab.
      // 4. Moving a tab group and the first unpinned tab is grouped:
      //    move the tab group right before the first unpinned tab's tab group.
      targetElement = this.tabs[this.pinnedTabCount];
      if ((targetElement as any).group) {
        targetElement = (targetElement as any).group;
      }
      moveBefore = true;
    }

    const getContainer = () =>
      element.pinned ? this.tabContainer.pinnedTabsContainer : this.tabContainer;

    this._handleTabMove(
      element,
      () => {
        if (moveBefore) {
          getContainer().insertBefore(element, targetElement);
        } else if (targetElement) {
          targetElement.after(element);
        } else {
          getContainer().appendChild(element);
        }
      },
      metricsContext,
    );
  },

  _moveTabsNextTo(elements: any[], targetElement: any, moveBefore = false, metricsContext?: any): void {
    this._moveTabNextTo(elements[0], targetElement, moveBefore, metricsContext);
    for (let i = 1; i < elements.length; i++) {
      this._moveTabNextTo(elements[i], elements[i - 1], false, metricsContext);
    }
  },

  /**
   * Put a new `<tab>` into the strip: after its opener / the current tab
   * when the prefs say so, inside a group when it belongs to one, among the
   * pinned tabs when pinned, at the end otherwise.
   */
  _insertTabAtIndex(
    tab: any,
    { tabIndex, elementIndex, ownerTab, openerTab, pinned, bulkOrderedOpen, tabGroup }: any = {},
  ): void {
    const win = this.window as any;
    // If this new tab is owned by another, assert that relationship
    if (ownerTab) {
      tab.owner = ownerTab;
    }

    // Ensure we have an index if one was not provided.
    if (typeof elementIndex != "number" && typeof tabIndex != "number") {
      // Move the new tab after another tab if needed, to the end otherwise.
      elementIndex = Infinity;
      if (
        !bulkOrderedOpen &&
        ((openerTab && Services.prefs.getBoolPref("browser.tabs.insertRelatedAfterCurrent")) ||
          Services.prefs.getBoolPref("browser.tabs.insertAfterCurrent"))
      ) {
        const lastRelatedTab = openerTab && this._lastRelatedTabMap.get(openerTab);
        const previousTab = lastRelatedTab || openerTab || this.selectedTab;
        if (!tabGroup) {
          tabGroup = previousTab.group;
        }
        if (
          Services.prefs.getBoolPref("browser.tabs.insertAfterCurrentExceptPinned") &&
          previousTab.pinned
        ) {
          elementIndex = Infinity;
        } else if (previousTab.visible) {
          elementIndex = previousTab.elementIndex + 1;
        } else if (previousTab == win.FirefoxViewHandler.tab) {
          elementIndex = 0;
        }

        if (lastRelatedTab) {
          lastRelatedTab.owner = null;
        } else if (openerTab) {
          tab.owner = openerTab;
        }
        // Always set related map if opener exists.
        if (openerTab) {
          this._lastRelatedTabMap.set(openerTab, tab);
        }
      }
    }

    let allItems: any[];
    let index: number;
    if (typeof elementIndex == "number") {
      allItems = this.tabContainer.ariaFocusableItems;
      index = elementIndex;
    } else {
      allItems = this.tabs;
      index = tabIndex;
    }
    // Ensure index is within bounds.
    if (tab.pinned) {
      index = Math.max(index, 0);
      index = Math.min(index, this.pinnedTabCount);
    } else {
      index = Math.max(index, this.pinnedTabCount);
      index = Math.min(index, allItems.length);
    }
    let itemAfter: any = allItems.at(index);

    if (pinned && !itemAfter?.pinned) {
      itemAfter = null;
    }
    // Prevent a flash of unstyled content by setting up the tab content
    // and inherited attributes before appending it (see Bug 1592054):
    tab.initialize();

    this.tabContainer._invalidateCachedTabs();

    if (tabGroup) {
      if (this.isTab(itemAfter) && itemAfter.group == tabGroup) {
        // Place at the front of, or between tabs in, the same tab group
        this.tabContainer.insertBefore(tab, itemAfter);
      } else {
        // Place tab at the end of the contextual tab group because one of:
        // 1) no `itemAfter` so `tab` should be the last tab in the tab strip
        // 2) `itemAfter` is in a different tab group
        tabGroup.appendChild(tab);
      }
    } else if (
      (this.isTab(itemAfter) && itemAfter.group?.tabs[0] == itemAfter) ||
      this.isTabGroupLabel(itemAfter)
    ) {
      // If there is ambiguity around whether or not a tab should be inserted
      // into a group (i.e. because the new tab is being inserted on the
      // edges of the group), prefer not to insert the tab into the group.
      //
      // We only need to handle the case where the tab is being inserted at
      // the starting boundary of a group because `insertBefore` called on
      // the tab just after a tab group will not add it to the group by
      // default.
      this.tabContainer.insertBefore(tab, itemAfter.group);
    } else {
      // Place ungrouped tab before `itemAfter` by default
      const tabContainer = pinned ? this.tabContainer.pinnedTabsContainer : this.tabContainer;
      tabContainer.insertBefore(tab, itemAfter);
    }

    this._updateTabsAfterInsert();

    if (pinned) {
      this._updateTabBarForPinnedTabs();
    }

    win.TabBarVisibility.update();
  },

  _elementIndexToTabIndex(elementIndex: number): number {
    if (elementIndex < 0) {
      return -1;
    }
    if (elementIndex >= this.tabContainer.ariaFocusableItems.length) {
      return this.tabs.length;
    }
    let element = this.tabContainer.ariaFocusableItems[elementIndex];
    if (this.isTabGroupLabel(element)) {
      element = element.group.tabs[0];
    }
    return element._tPos;
  },

  _isFirstOrLastInTabGroup(tab: MozTabbrowserTab): boolean {
    if ((tab as any).group) {
      const groupTabs = (tab as any).group.tabs || [];
      return groupTabs[0] === tab || groupTabs[groupTabs.length - 1] === tab;
    }
    return false;
  },

  /** Is `tab` the only open, visible tab in this window? */
  _isLastTabInWindow(tab: MozTabbrowserTab): boolean {
    for (const otherTab of this.tabs) {
      if (otherTab != tab && (otherTab as any).isOpen && !(otherTab as any).hidden) {
        return false;
      }
    }
    return true;
  },

  // ==========================================================================
  // Internal Tab Group & Split View Methods
  // tabbrowser.js L3368~L3704
  // ==========================================================================


  _createTabSplitView(options: any): any {
    const splitview = this.window.document.createXULElement("tab-split-view-wrapper", {
      is: "tab-split-view-wrapper",
    });
    if (options?.id) {
      (splitview as any).splitViewId = options.id;
    }
    return splitview;
  },

  /**
   * Ensure a `split-view-footer` element exists for the given tab's panel.
   * Mirrors Firefox's `tabbrowser.js#insertSplitViewFooter`.
   *
   * @param tab - The tab whose linked panel should receive the footer
   */
  _insertSplitViewFooter(tab: MozTabbrowserTab): void {
    const panelEl = this.window.document.getElementById((tab as any).linkedPanel);
    if (panelEl?.querySelector("split-view-footer")) return;
    if (panelEl) {
      const footer = (this.window.document as any).createXULElement("split-view-footer");
      footer.setTab(tab);
      panelEl.appendChild(footer);
    }
  },

  /**
   * Split `tabs` into the groups they would empty out entirely, and the
   * remaining individual tabs.
   */
  _separateWholeGroups(tabs: MozTabbrowserTab[]): [any[], MozTabbrowserTab[]] {
    /**
     * Map of tab group to surviving tabs in the group.
     * If any of the `tabs` to be removed belong to a tab group, keep track
     * of how many tabs in the tab group will be left after removing `tabs`.
     * For any tab group with 0 surviving tabs, we can know that that tab
     * group will be removed as a consequence of removing these `tabs`.
     */
    const tabGroupSurvivingTabs = new Map<any, Set<any>>();
    const wholeGroups: any[] = [];
    for (const tab of tabs as any[]) {
      if (tab.group) {
        if (!tabGroupSurvivingTabs.has(tab.group)) {
          tabGroupSurvivingTabs.set(tab.group, new Set(tab.group.tabs));
        }
        tabGroupSurvivingTabs.get(tab.group)!.delete(tab);
      }
    }

    for (const [tabGroup, survivingTabs] of tabGroupSurvivingTabs.entries()) {
      if (!survivingTabs.size) {
        wholeGroups.push(tabGroup);
        tabs = tabs.filter((t) => !tabGroup.tabs.includes(t));
      }
    }

    return [wholeGroups, tabs];
  },

  // ==========================================================================
  // Internal Tab State & Event Methods
  // tabbrowser.js L1784~L2153
  // ==========================================================================


  // upstream: _handleKeyDownEvent@1c5fb13ad8 FIREFOX_143_0_1_RELEASE
  _handleKeyDownEvent(event: KeyboardEvent): void {
    if (!event.isTrusted || event.defaultCancelled || (event as any).defaultPreventedByChrome) {
      return;
    }

    const action = ShortcutUtils.getSystemActionForEvent(event);
    switch (action) {
      case ShortcutUtils.TOGGLE_CARET_BROWSING:
        this._maybeRequestReplyFromRemoteContent(event);
        return;
      case ShortcutUtils.MOVE_TAB_BACKWARD:
        this.moveTabBackward();
        event.preventDefault();
        return;
      case ShortcutUtils.MOVE_TAB_FORWARD:
        this.moveTabForward();
        event.preventDefault();
        return;
      case ShortcutUtils.CLOSE_TAB:
        if (this.multiSelectedTabsCount) {
          this.removeMultiSelectedTabs();
        } else if (!this.selectedTab.pinned) {
          this.removeCurrentTab({ animate: true });
        }
        event.preventDefault();
        break;
    }
  },

  // upstream: _handleKeyPressEvent@dc042f15bc FIREFOX_143_0_1_RELEASE
  _handleKeyPressEvent(event: KeyboardEvent): void {
    if (!event.isTrusted || event.defaultCancelled || (event as any).defaultPreventedByChrome) {
      return;
    }

    const action = ShortcutUtils.getSystemActionForEvent(event, { rtl: RTL_UI });
    switch (action) {
      case ShortcutUtils.TOGGLE_CARET_BROWSING:
        if (!event.defaultPrevented && !this._maybeRequestReplyFromRemoteContent(event)) {
          this.toggleCaretBrowsing();
        }
        break;
      case ShortcutUtils.NEXT_TAB:
        if (AppConstants.platform === "macosx") {
          this.tabContainer.advanceSelectedTab(1, true);
          event.preventDefault();
        }
        break;
      case ShortcutUtils.PREVIOUS_TAB:
        if (AppConstants.platform === "macosx") {
          this.tabContainer.advanceSelectedTab(-1, true);
          event.preventDefault();
        }
        break;
    }
  },

  // ==========================================================================
  // Internal Utility Methods
  // tabbrowser.js L872~L1053
  // ==========================================================================

  /**
   * 162 から本家は `{ isUserTriggered, telemetrySource }` を一つの `metricsContext` にまとめて受け渡し、
   * BrowserUsageTelemetry は event.detail.metricsContext を読む。古い呼びかた(二つの鍵)も、
   * 新しい呼びかた(metricsContext)も受けて、ここで一つにする。
   */
  _metricsContextOf(options: any = {}): { isUserTriggered: boolean; telemetrySource: string } {
    if (options?.metricsContext) return options.metricsContext;
    return {
      isUserTriggered: !!options?.isUserTriggered,
      telemetrySource: options?.telemetrySource ?? this.TabMetrics.METRIC_SOURCE.UNKNOWN,
    };
  },

  _notifyPinnedStatus(aTab: MozTabbrowserTab, options: any = {}): void {
    const metricsContext = this._metricsContextOf(options);
    const telemetrySource = metricsContext.telemetrySource;
    const tab = aTab as any;
    // browsingContext is expected to not be defined on discarded tabs.
    if (tab.linkedBrowser.browsingContext) {
      tab.linkedBrowser.browsingContext.isAppTab = tab.pinned;
    }

    const event = new CustomEvent(tab.pinned ? "TabPinned" : "TabUnpinned", {
      bubbles: true,
      cancelable: false,
      detail: { telemetrySource, metricsContext },
    });
    tab.dispatchEvent(event);
  },

  /**
   * `nsIObserver` callback — handles preference changes and service
   * notifications that affect tab state.
   *
   * Observed topics: `contextual-identity-updated`,
   * `process-creation`, `nsPref:changed` (for audio/autoplay prefs).
   */
  // upstream: observe@be3b0790c8 FIREFOX_143_0_1_RELEASE
  observe(subject: any, topic: string) {
    switch (topic) {
      case "contextual-identity-updated": {
        const identity = subject.wrappedJSObject;
        for (const tab of this.tabs) {
          if ((tab as any).getAttribute("usercontextid") == identity.userContextId) {
            ContextualIdentityService.setTabStyle(tab);
          }
        }
        break;
      }
    }
  },
  // ==========================================================================
  // Focus around a tab switch
  // tabbrowser.js L2047~L2180 — AsyncTabSwitcher calls both.
  // ==========================================================================

  // upstream: _adjustFocusBeforeTabSwitch@2cd465928f FIREFOX_143_0_1_RELEASE
  _adjustFocusBeforeTabSwitch(oldTab: any, newTab: any) {
    if (this._previewMode) return;
    const win = this.window as any;
    const gURLBar = win.gURLBar;
    const doc: any = this.window.document;
    const oldBrowser = oldTab.linkedBrowser;
    const newBrowser = newTab.linkedBrowser;

    gURLBar.getBrowserState(oldBrowser).urlbarFocused = gURLBar.focused;

    if (this._asyncTabSwitching) {
      newBrowser._userTypedValueAtBeforeTabSwitch = newBrowser.userTypedValue;
    }

    if (this.isFindBarInitialized(oldTab)) {
      const findBar = this.getCachedFindBar(oldTab);
      oldTab._findBarFocused =
        !findBar.hidden && findBar._findField.getAttribute("focused") == "true";
    }

    const activeEl = doc.activeElement;
    // If focus is on the old tab, move it to the new tab.
    if (activeEl == oldTab) {
      newTab.focus();
    } else if (win.gMultiProcessBrowser && activeEl != newBrowser && activeEl != newTab) {
      // In e10s, if focus isn't already in the tabstrip or on the new browser,
      // and the new browser's previous focus wasn't in the url bar but focus is
      // there now, we need to adjust focus further.
      const keepFocusOnUrlBar =
        newBrowser && gURLBar.getBrowserState(newBrowser).urlbarFocused && gURLBar.focused;
      if (!keepFocusOnUrlBar) {
        // Clear focus so that _adjustFocusAfterTabSwitch can detect if
        // some element has been focused and respect that.
        doc.activeElement.blur();
      }
    }
  },

  // upstream: _adjustFocusAfterTabSwitch@d0ad030362 FIREFOX_143_0_1_RELEASE
  _adjustFocusAfterTabSwitch(newTab: any) {
    const win = this.window as any;
    const gURLBar = win.gURLBar;
    const doc: any = this.window.document;
    // Don't steal focus from the tab bar.
    if (doc.activeElement == newTab) return;

    const newBrowser = this.getBrowserForTab(newTab) as any;

    if (newBrowser.hasAttribute("tabDialogShowing")) {
      newBrowser.tabDialogBox.focus();
      return;
    }
    // Focus the location bar if it was previously focused for that tab.
    // In full screen mode, only bother making the location bar visible
    // if the tab is a blank one.
    if (gURLBar.getBrowserState(newBrowser).urlbarFocused) {
      const selectURL = () => {
        if (this._asyncTabSwitching) {
          // Suppress popup notifications while the switch is in flight.
          newBrowser._awaitingSetURI = true;
          // gURLBar.setURI() (reached from onLocationChange in
          // updateCurrentBrowser) would release the selection that
          // gURLBar.select() makes, so restore it only after SetURI fired.
          const currentActiveElement = doc.activeElement;
          gURLBar.inputField.addEventListener("SetURI", () => {
            delete newBrowser._awaitingSetURI;
            // If the user typed into the URL bar for this browser in the
            // meantime, focusing would select and overwrite that text.
            const userTypedValueAtBeforeTabSwitch = newBrowser._userTypedValueAtBeforeTabSwitch;
            delete newBrowser._userTypedValueAtBeforeTabSwitch;
            if (newBrowser.userTypedValue && newBrowser.userTypedValue != userTypedValueAtBeforeTabSwitch) return;
            if (currentActiveElement != doc.activeElement) return;
            gURLBar.restoreSelectionStateForBrowser(newBrowser);
          }, { once: true });
        } else {
          gURLBar.restoreSelectionStateForBrowser(newBrowser);
        }
      };

      // A page in DOM fullscreen (say, a video) leaves fullscreen when a tab
      // opens; wait for that before selecting the url field.
      if (doc.documentElement.hasAttribute("inDOMFullscreen")) {
        win.addEventListener("MozDOMFullscreen:Exited", selectURL, { once: true, wantsUntrusted: false });
        return;
      }
      if (!win.fullScreen || newTab.isEmpty) {
        selectURL();
        return;
      }
    }

    // Focus the find bar if it was previously focused for that tab.
    if (win.gFindBarInitialized && !win.gFindBar.hidden && (this.selectedTab as any)._findBarFocused) {
      win.gFindBar._findField.focus();
    }
  },
} satisfies Partial<TabbrowserCompat> & ThisType<TabbrowserCompat>;
