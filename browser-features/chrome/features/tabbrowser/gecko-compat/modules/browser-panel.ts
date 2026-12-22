// SPDX-License-Identifier: MPL-2.0
// Ported from tabbrowser.js L816~L2153
// Section: Panels & Containers — "how are panels and containers set up?"

import type { TabbrowserCompat } from "../TabbrowserCompat.ts";
import { TabProgressListener, URILoadingWrapper } from "../tabbrowser-scope.ts";
import { setTabPermanentKey } from "../compat-helpers.ts";

/** @augments TabbrowserCompat */
declare module "../TabbrowserCompat.ts" {
  interface TabbrowserCompat {
    _generateUniquePanelID(): string;
    getPanel(browser: XULBrowserElement): any;
    // Class fields used by this module
    _uniquePanelIDCounter: number;
    // Methods provided by this module
    getBrowserContainer(browser?: any): any;
    // Methods called by this module but defined elsewhere
    _appendStatusPanel(): void;
    appendStatusPanel(browser?: any): any;
    addNewBadge(tab: MozTabbrowserTab, options?: any): void;
  }
}

export const methods = {
  // upstream: _generateUniquePanelID@5a58d3aab5 FIREFOX_143_0_1_RELEASE
  _generateUniquePanelID(): string {
    if (!this._uniquePanelIDCounter) {
      this._uniquePanelIDCounter = 0;
    }
    const outerID = this.window.docShell!.outerWindowID;
    // We want panel IDs to be globally unique, that's why we include the
    // window ID. We switched to a monotonic counter as Date.now() lead
    // to random failures because of colliding IDs.
    return `panel-${outerID}-${++this._uniquePanelIDCounter}`;
  },

  /** Park the status panel next to the selected browser. */
  // upstream: _appendStatusPanel@2e20ecf386 FIREFOX_143_0_1_RELEASE
  _appendStatusPanel() {
    this.selectedBrowser!.insertAdjacentElement("afterend", (this.window as any).StatusPanel.panel);
  },

  /** Ours: same as upstream's 154 `appendStatusPanel`, which takes any browser (default selectedBrowser). */
  // upstream: appendStatusPanel@?? FIREFOX_154_0_RELEASE
  appendStatusPanel(browser?: any) {
    browser ??= this.selectedBrowser;
    browser.insertAdjacentElement("afterend", (this.window as any).StatusPanel.panel);
  },

  // upstream: _setupInitialBrowserAndTab@d31fbac6db FIREFOX_143_0_1_RELEASE
  _setupInitialBrowserAndTab() {
    // See browser.js for the meaning of window.arguments
    let userContextId = (this.window as any).arguments && (this.window as any).arguments[5];

    let openWindowInfo = (this.window.docShell as any).treeOwner
      .QueryInterface(Ci.nsIInterfaceRequestor)
      .getInterface(Ci.nsIAppWindow).initialOpenWindowInfo;

    if (!openWindowInfo && (this.window as any).arguments && (this.window as any).arguments[11]) {
      openWindowInfo = (this.window as any).arguments[11];
    }

    let extraOptions;
    if ((this.window as any).arguments?.[1] instanceof Ci.nsIPropertyBag2) {
      extraOptions = (this.window as any).arguments[1];
    }

    let triggeringRemoteType;
    if (extraOptions?.hasKey("triggeringRemoteType")) {
      triggeringRemoteType = extraOptions.getPropertyAsACString("triggeringRemoteType");
    }

    const tabArgument = gBrowserInit.getTabToAdopt();

    let remoteType;
    let initialBrowsingContextGroupId;

    if (tabArgument && tabArgument.hasAttribute("usercontextid")) {
      userContextId = parseInt(tabArgument.getAttribute("usercontextid"), 10);
    }

    if (openWindowInfo) {
      userContextId = openWindowInfo.originAttributes.userContextId;
    }

    const remoteTypeOptions: any = { window: this.window, userContextId };
    if (triggeringRemoteType) {
      // 親 process は選ばせない(NOT_REMOTE を preferredRemoteType にはしない)
      remoteTypeOptions.preferredRemoteType = triggeringRemoteType;
    }

    if (tabArgument && tabArgument.linkedBrowser) {
      remoteType = tabArgument.linkedBrowser.remoteType;
      initialBrowsingContextGroupId = tabArgument.linkedBrowser.browsingContext?.group.id;
    } else if (openWindowInfo) {
      if (openWindowInfo.isRemote) {
        remoteType = ChromeUtils.predictRemoteTypeForURI(null, remoteTypeOptions);
      } else {
        remoteType = E10SUtils.NOT_REMOTE;
      }
    } else {
      let uriToLoad = gBrowserInit.uriToLoadPromise;
      if (uriToLoad && Array.isArray(uriToLoad)) {
        uriToLoad = uriToLoad[0];
      }

      if (uriToLoad && typeof uriToLoad === "string") {
        remoteType = ChromeUtils.predictRemoteTypeForURI(uriToLoad, remoteTypeOptions);
      } else {
        if (Cu.isInAutomation) {
          ChromeUtils.releaseAssert(
            !triggeringRemoteType,
            "Unexpected triggeringRemoteType with no uriToLoad"
          );
        }
        remoteType = E10SUtils.PRIVILEGEDABOUT_REMOTE_TYPE;
      }
    }

    const createOptions = {
      uriIsAboutBlank: false,
      userContextId,
      initialBrowsingContextGroupId,
      remoteType,
      openWindowInfo,
    };

    const browser = this.createBrowser(createOptions);
    browser.setAttribute("primary", "true");
    if (gBrowserAllowScriptsToCloseInitialTabs) {
      browser.setAttribute("allowscriptstoclose", "true");
    }
    browser.droppedLinkHandler = (this.window as any).handleDroppedLink;
    browser.loadURI = URILoadingWrapper.loadURI.bind(URILoadingWrapper, browser);
    browser.fixupAndLoadURIString = URILoadingWrapper.fixupAndLoadURIString.bind(
      URILoadingWrapper,
      browser
    );

    const uniqueId = this._generateUniquePanelID();
    const panel = this.getPanel(browser);
    panel.id = uniqueId;
    this.tabpanels.appendChild(panel);

    const tab = this.tabs[0] as any;
    tab.linkedPanel = uniqueId;
    this._selectedTab = tab;
    this._selectedBrowser = browser;
    setTabPermanentKey(tab, browser.permanentKey);
    tab._tPos = 0;
    tab._fullyOpen = true;
    tab.linkedBrowser = browser;

    if (userContextId) {
      tab.setAttribute("usercontextid", userContextId);
      ContextualIdentityService.setTabStyle(tab);
    }

    this._tabForBrowser.set(browser, tab);

    this._appendStatusPanel();

    // This is the initial browser, so it's usually active; the default is false
    // so we have to update it:
    browser.docShellIsActive = this.shouldActivateDocShell(browser);

    // Hook the browser up with a progress listener.
    const tabListener = new TabProgressListener(this, tab, browser, true, false);
    const filter: any = Cc["@mozilla.org/appshell/component/browser-status-filter;1"]
      .createInstance(Ci.nsIWebProgress);
    filter.addProgressListener(tabListener, Ci.nsIWebProgress.NOTIFY_ALL!);
    this._tabListeners.set(tab, tabListener);
    this._tabFilters.set(tab, filter);
    browser.webProgress.addProgressListener(filter, Ci.nsIWebProgress.NOTIFY_ALL!);
  },

  /**
   * Returns the `<tabpanel>` element that contains `browser`.
   */
  // upstream: getPanel@10d14ee553 FIREFOX_143_0_1_RELEASE
  getPanel(browser: XULBrowserElement): any {
    return this.getBrowserContainer(browser).parentNode;
  },

  /**
   * Returns the `.browserContainer` `<vbox>` that wraps `browser`'s stack.
   * Defaults to `selectedBrowser` when not provided.
   */
  // upstream: getBrowserContainer@e3461fb2e1 FIREFOX_143_0_1_RELEASE
  getBrowserContainer(browser?: XULBrowserElement): any {
    return ((browser || this.selectedBrowser) as any).parentNode.parentNode;
  },
} satisfies Partial<TabbrowserCompat> & ThisType<TabbrowserCompat>;
