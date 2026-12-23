// SPDX-License-Identifier: MPL-2.0
/// <reference path="./gecko-types.d.ts" />

import { TabProgressListener, URILoadingWrapper, updateUserContextUIIndicator } from "./tabbrowser-scope.ts";

// Module method mixes (real implementations ported from Firefox tabbrowser.js)
import * as internals from "./modules/internals.ts";
import * as lifecycle from "./modules/lifecycle.ts";
import * as tabCrud from "./modules/tab-crud.ts";
import * as browserFindbar from "./modules/browser-findbar.ts";
import * as browserSwap from "./modules/browser-swap.ts";
import * as browserCreate from "./modules/browser-create.ts";
import * as tabMisc from "./modules/tab-misc.ts";
import * as tabEvents from "./modules/tab-events.ts";
import * as tabInfo from "./modules/tab-info.ts";
import * as browserDiscard from "./modules/browser-discard.ts";
import * as titleIcon from "./modules/title-icon.ts";
import * as extended from "./modules/extended.ts";
import * as splitViewOps from "./modules/split-view-ops.ts";
import * as tabDedup from "./modules/tab-dedup.ts";
import * as tabCollection from "./modules/tab-collection.ts";
import * as tabGroups from "./modules/tab-groups.ts";
import * as browserPanel from "./modules/browser-panel.ts";
import * as tabKeyboard from "./modules/tab-keyboard.ts";

// Access globals available in the Chrome context
declare const ChromeUtils: any;
declare const Services: any;
declare const Ci: any;

/**
 * TabbrowserCompat - gBrowser Replacement
 * 
 * This class masquerades as the original Tabbrowser class to maintain 
 * compatibility with existing .sys.mjs modules and chrome scripts.
 */
export class TabbrowserCompat {
  _initialized = false;
  _uniquePanelIDCounter = 0;

  // ---- Fields, in tabbrowser.js order (L219~L380). ----------------------
  // upstream: closingTabsEnum@760eb8ff93 FIREFOX_143_0_1_RELEASE
  closingTabsEnum = {
    ALL: 0, OTHER: 1, TO_START: 2, TO_END: 3, MULTI_SELECTED: 4, DUPLICATES: 6, ALL_DUPLICATES: 7,
  };
  // upstream: _lastRelatedTabMap@f0bb0257f0 FIREFOX_143_0_1_RELEASE
  _lastRelatedTabMap = new WeakMap<any, any>();
  // upstream: mProgressListeners@57984f5405 FIREFOX_143_0_1_RELEASE
  mProgressListeners: any[] = [];
  // upstream: mTabsProgressListeners@ca7c4c5c4a FIREFOX_143_0_1_RELEASE
  mTabsProgressListeners: any[] = [];
  // upstream: _tabListeners@51c50a31f2 FIREFOX_143_0_1_RELEASE
  _tabListeners = new Map<any, any>();
  // upstream: _tabFilters@586937d7f4 FIREFOX_143_0_1_RELEASE
  _tabFilters = new Map<any, any>();
  /** Browsers between WillChangeBrowserRemoteness and DidChangeBrowserRemoteness. */
  _changingRemoteness = new WeakSet<any>();
  // upstream: _isBusy@68f7b149ce FIREFOX_143_0_1_RELEASE
  _isBusy = false;
  // upstream: _awaitingToggleCaretBrowsingPrompt@c4ece010b1 FIREFOX_143_0_1_RELEASE
  _awaitingToggleCaretBrowsingPrompt = false;
  // upstream: _previewMode@a0743a163e FIREFOX_143_0_1_RELEASE
  _previewMode = false;
  // upstream: _lastFindValue@d1dffa1800 FIREFOX_143_0_1_RELEASE
  _lastFindValue = "";
  // upstream: _contentWaitingCount@f63ae837da FIREFOX_143_0_1_RELEASE
  _contentWaitingCount = 0;
  // upstream: _tabLayerCache@39645a0ef6 FIREFOX_143_0_1_RELEASE
  _tabLayerCache: any[] = [];
  // upstream: tabAnimationsInProgress@6a0b467752 FIREFOX_143_0_1_RELEASE
  tabAnimationsInProgress = 0;
  // upstream: _tabForBrowser@1d71fc4fd0 FIREFOX_143_0_1_RELEASE
  _tabForBrowser = new Map<any, any>();
  // The <browser> members a lazy browser stands in for (see _createLazyBrowser).
  // upstream: _browserBindingProperties@9994be42a5 FIREFOX_143_0_1_RELEASE
  _browserBindingProperties = [
    "canGoBack",
    "canGoForward",
    "goBack",
    "goForward",
    "permitUnload",
    "reload",
    "reloadWithFlags",
    "stop",
    "loadURI",
    "fixupAndLoadURIString",
    "gotoIndex",
    "currentURI",
    "documentURI",
    "remoteType",
    "preferences",
    "imageDocument",
    "isRemoteBrowser",
    "messageManager",
    "getTabBrowser",
    "finder",
    "fastFind",
    "sessionHistory",
    "contentTitle",
    "characterSet",
    "fullZoom",
    "textZoom",
    "tabHasCustomZoom",
    "webProgress",
    "addProgressListener",
    "removeProgressListener",
    "audioPlaybackStarted",
    "audioPlaybackStopped",
    "resumeMedia",
    "mute",
    "unmute",
    "blockedPopups",
    "lastURI",
    "purgeSessionHistory",
    "stopScroll",
    "startScroll",
    "userTypedValue",
    "userTypedClear",
    "didStartLoadSinceLastUserTyping",
    "audioMuted",
  ];
  // upstream: _removingTabs@943a93a5b0 FIREFOX_143_0_1_RELEASE
  _removingTabs = new Set<any>();
  // upstream: _multiSelectedTabsSet@e23816d97d FIREFOX_143_0_1_RELEASE
  _multiSelectedTabsSet = new WeakSet<any>();
  // upstream: _lastMultiSelectedTabRef@c20988c9f9 FIREFOX_143_0_1_RELEASE
  _lastMultiSelectedTabRef: any = null;
  // upstream: _clearMultiSelectionLocked@7dee37d1d8 FIREFOX_143_0_1_RELEASE
  _clearMultiSelectionLocked = false;
  // upstream: _clearMultiSelectionLockedOnce@797d6fe716 FIREFOX_143_0_1_RELEASE
  _clearMultiSelectionLockedOnce = false;
  // upstream: _multiSelectChangeStarted@682e817bb4 FIREFOX_143_0_1_RELEASE
  _multiSelectChangeStarted = false;
  // upstream: _multiSelectChangeAdditions@3dff4f8f4e FIREFOX_143_0_1_RELEASE
  _multiSelectChangeAdditions = new Set<any>();
  // upstream: _multiSelectChangeRemovals@65d7cb33b7 FIREFOX_143_0_1_RELEASE
  _multiSelectChangeRemovals = new Set<any>();
  // upstream: _multiSelectChangeSelected@561ccd3dcf FIREFOX_143_0_1_RELEASE
  _multiSelectChangeSelected = false;
  // upstream: _windowIsClosing@9a2cc6de12 FIREFOX_143_0_1_RELEASE
  _windowIsClosing = false;
  // upstream: preloadedBrowser@271cf2c4d2 FIREFOX_143_0_1_RELEASE
  preloadedBrowser: any = null;
  // upstream: _printPreviewBrowsers@8a83c8e884 FIREFOX_143_0_1_RELEASE
  _printPreviewBrowsers = new Set<any>();
  // upstream: _switcher@f0d2ebed35 FIREFOX_143_0_1_RELEASE
  _switcher: any = null;
  _selectedTab: any = null;
  _selectedBrowser: any = null;
  /** The <tab-split-view-wrapper> whose tabs share the deck, or null (154's #activeSplitView). */
  _activeSplitView: any = null;
  /**
   * This defines a proxy which allows us to access browsers by
   * index without actually creating a full array of browsers.
   */
  // upstream: browsers@3c50d4d383 FIREFOX_143_0_1_RELEASE
  browsers: any = new Proxy([] as any, {
    has: (_target: any, name: any) => {
      if (typeof name == "string" && Number.isInteger(parseInt(name))) {
        return name in this.tabs;
      }
      return false;
    },
    get: (target: any, name: any) => {
      if (name == "length") {
        return this.tabs.length;
      }
      if (typeof name == "string" && Number.isInteger(parseInt(name))) {
        if (!(name in this.tabs)) {
          return undefined;
        }
        return (this.tabs as any)[name].linkedBrowser;
      }
      return target[name];
    },
  });
  // upstream: _soundPlayingAttrRemovalTimer@d71e08ee39 FIREFOX_143_0_1_RELEASE
  _soundPlayingAttrRemovalTimer = 0;
  // upstream: _hoverTabTimer@f3225a41b2 FIREFOX_143_0_1_RELEASE
  _hoverTabTimer: any = null;
  // upstream: _nextNotificationBoxId@465d14202c FIREFOX_143_0_1_RELEASE
  _nextNotificationBoxId = 0;
  _tabNotificationDeck: any = null;
  // upstream: _dataURLRegEx@4c2b990609 FIREFOX_143_0_1_RELEASE
  _dataURLRegEx = /^data:/;
  // upstream: _nonPrintingRegEx@413d04aa9b FIREFOX_143_0_1_RELEASE
  _nonPrintingRegEx = /^(?:\s|\u00A0)*$/;

  // ---- Ours. --------------------------------------------------------------
  // tabbrowser.js: AsyncTabSwitcher and friends reach the window and the
  // document through these, not through `window`. 143 reads `ownerGlobal`;
  // 149 以降は `documentGlobal`(155 では要素の ownerGlobal 自体が消えた)。
  // どちらの runtime でも通るように両方名乗る。
  // upstream: ownerGlobal@ed8ea8d6f7 FIREFOX_143_0_1_RELEASE
  ownerGlobal: Window;
  documentGlobal: Window;
  // upstream: ownerDocument@fdbc07a646 FIREFOX_143_0_1_RELEASE
  ownerDocument: Document;
  /** 窓のタイトルの部品。155 は隠し要素の textContent から読む。 */
  _cachedTitleInfo: Record<string, string> | null = null;
  _taskbarTab: any = null;
  _taskbarTabTitle: string | null = null;
  _taskbarTabTitleLastProfile: string | null = null;
  _tabSwitchTelemetry = new Map<string, { count: number; timestamp: number }>();
  _previousURL: string | null = null;
  _tabpanelsSelectHandler: any = null;
  _asyncTabSwitching = false;
  /** Read by `set selectedTab`; browser-fullScreenAndPointerLock.js sets it. */
  _allowTabChange?: boolean;

  constructor(public window: Window) {
    this.ownerGlobal = window;
    this.documentGlobal = window;
    this.ownerDocument = (window as any).document;
    // Define lazy module getters exactly like tabbrowser.js (Lines 105-130)
    ChromeUtils.defineESModuleGetters(this, {
      AsyncTabSwitcher: "moz-src:///browser/components/tabbrowser/AsyncTabSwitcher.sys.mjs",
      SmartTabGroupingManager: "moz-src:///browser/components/tabbrowser/SmartTabGrouping.sys.mjs",
      SponsorProtection: "moz-src:///browser/components/newtab/SponsorProtection.sys.mjs",
      TabMetrics: "moz-src:///browser/components/tabbrowser/TabMetrics.sys.mjs",
      GenAI: "resource:///modules/GenAI.sys.mjs",
      TabNotes: "moz-src:///browser/components/tabnotes/TabNotes.sys.mjs",
    });
    // Modules upstream moved from resource:// to moz-src:// between the versions
    // this port runs on. Try the newer path first, then the older one, so one
    // build works on both sides of the move.
    //   UrlbarProviderOpenTabs: resource:///modules (143) → moz-src (154)
    //   TabStateFlusher:        resource:///modules/sessionstore (155) → moz-src (156/157)
    //   PictureInPicture:       resource://gre/modules (older) → moz-src (155)
    //   TaskbarTabs(Utils):     resource:///modules/taskbartabs → moz-src (162)
    const movedModules: Record<string, string[]> = {
      UrlbarProviderOpenTabs: [
        "moz-src:///browser/components/urlbar/UrlbarProviderOpenTabs.sys.mjs",
        "resource:///modules/UrlbarProviderOpenTabs.sys.mjs",
      ],
      TabStateFlusher: [
        "moz-src:///browser/components/sessionstore/TabStateFlusher.sys.mjs",
        "resource:///modules/sessionstore/TabStateFlusher.sys.mjs",
      ],
      PictureInPicture: [
        "moz-src:///toolkit/components/pictureinpicture/PictureInPicture.sys.mjs",
        "resource://gre/modules/PictureInPicture.sys.mjs",
      ],
      TaskbarTabs: [
        "moz-src:///browser/components/taskbartabs/TaskbarTabs.sys.mjs",
        "resource:///modules/taskbartabs/TaskbarTabs.sys.mjs",
      ],
      TaskbarTabsUtils: [
        "moz-src:///browser/components/taskbartabs/TaskbarTabsUtils.sys.mjs",
        "resource:///modules/taskbartabs/TaskbarTabsUtils.sys.mjs",
      ],
    };
    for (const [name, urls] of Object.entries(movedModules)) {
      ChromeUtils.defineLazyGetter(this, name, () => {
        for (const url of urls) {
          try { return ChromeUtils.importESModule(url)[name]; } catch (_) { /* next */ }
        }
        throw new Error(`${name}.sys.mjs not found under any of: ${urls.join(", ")}`);
      });
    }
  }

  // Filled in by defineESModuleGetters above (type only; `declare` emits nothing).
  declare readonly AsyncTabSwitcher: any;
  declare readonly PictureInPicture: any;
  declare readonly SmartTabGroupingManager: any;
  declare readonly SponsorProtection: any;
  declare readonly TabMetrics: any;
  declare readonly TabStateFlusher: any;
  declare readonly TaskbarTabsUtils: any;
  declare readonly TaskbarTabs: any;
  declare readonly UrlbarProviderOpenTabs: any;
  declare readonly GenAI: any;
  declare readonly TabNotes: any;
  // Lazy preference getters, defined in init() as tabbrowser.js does.
  declare readonly _shouldExposeContentTitle: boolean;
  declare readonly _shouldExposeContentTitlePbm: boolean;
  declare readonly _showTabCardPreview: boolean;
  declare readonly _allowTransparentBrowser: boolean;
  declare readonly _tabGroupsEnabled: boolean;
  declare readonly showPidAndActiveness: boolean;
  declare readonly _unloadTabInContextMenu: boolean;
  declare readonly _notificationEnableDelay: number;

  // DOM elements bound in _bindDomElements() — matches original tabbrowser.js.
  // `tabContainer` is a getter from tab-collection; an instance field here
  // would shadow it, hence `declare`.
  declare readonly tabContainer: any;
  tabGroupMenu: any = null;
  tabNoteMenu: any = null;
  tabbox: any = null;
  tabpanels: any = null;
  pinnedTabsContainer: any = null;
  splitViewCommandSet: any = null;

  // Called by initCompat before init(); init() itself comes from lifecycle.ts.
  _bindDomElements() {
    const doc = (this.window as any).document;
    this.tabGroupMenu = doc.getElementById("tab-group-editor");
    this.tabNoteMenu = doc.getElementById("tab-note-menu");
    this.tabbox = doc.getElementById("tabbrowser-tabbox");
    this.tabpanels = doc.getElementById("tabbrowser-tabpanels");
    this.pinnedTabsContainer = doc.getElementById("pinned-tabs-container");
    this.splitViewCommandSet = doc.getElementById("splitViewCommands");
  }

  /**
   * Firefox's own Tabbrowser has already run init() by the time
   * browser-window-domcontentloaded fires, so the initial <tab> and its
   * browser are in the strip. Take them as ours.
   */
  _adoptExistingTabs() {
    // Firefox's Tabbrowser already numbered the panels it made (panel-<win>-1
    // for the first tab). Two counters starting at 0 would hand the next tab
    // the same id, and a tabbox cannot tell two tabs apart by one panel.
    for (const panel of Array.from(this.tabpanels.children) as Element[]) {
      const m = /^panel-\d+-(\d+)$/.exec(panel.id);
      if (m) this._uniquePanelIDCounter = Math.max(this._uniquePanelIDCounter, Number(m[1]));
    }
    for (const tab of this.tabs as any[]) {
      if (tab.linkedBrowser) this._tabForBrowser.set(tab.linkedBrowser, tab);
      if (tab.selected) {
        this._selectedTab = tab;
        this._selectedBrowser = tab.linkedBrowser;
      }
    }
    console.debug(`[noraneko/tabbrowser] adopted ${this.tabs.length} existing tab(s)`);
  }

  // Expose panel container for legacy direct DOM access
  get mPanelContainer() { return this.tabpanels; }

  // Synchronously create minimal XUL-like DOM elements for legacy modules.
  _xulEl(tagName: string, attrs?: Record<string, any>) {
    const doc = (this.window as any).document;
    let el: Element;
    // A customized built-in (`is`) only upgrades when passed at creation;
    // setAttribute("is") afterwards leaves a plain <tab>/<browser>.
    const init = attrs?.is ? { is: attrs.is } : undefined;
    try {
      if (typeof doc.createXULElement === "function") {
        el = doc.createXULElement(tagName, init);
      } else {
        el = doc.createElement(tagName, init);
      }
    } catch (_) {
      el = doc.createElement(tagName, init);
    }
    if (attrs) {
      for (const k of Object.keys(attrs)) {
        if (k === "is") continue;
        const v = attrs[k];
        if (k === "class" || k === "className") (el as any).className = v;
        else el.setAttribute(k, String(v));
      }
    }
    return el;
  }

  /**
   * Put a tab's <browser> into the panel deck and hook it up: progress
   * listener, drop handler, load wrappers. Also what tabs.js reaches for
   * (getRelatedElement) when a selected tab has no linkedPanel yet, and what
   * a lazy browser's first real use goes through.
   */
  /**
   * 156 で本家は `_insertBrowser` を公開の `insertBrowser` にした。tabs.mjs の
   * getRelatedElement が lazy タブを選ぶときに呼ぶ。中身は同じ。
   */
  insertBrowser(aTab: any, aInsertedOnTabCreation = false) {
    return this._insertBrowser(aTab, aInsertedOnTabCreation);
  }

  // upstream: _insertBrowser@289fa96bb0 FIREFOX_143_0_1_RELEASE
  _insertBrowser(aTab: any, aInsertedOnTabCreation = false) {
    const window = this.window as any;

    // If browser is already inserted or window is closed don't do anything.
    if (aTab.linkedPanel || window.closed) {
      return;
    }

    const browser = aTab.linkedBrowser;

    // If browser is a lazy browser, delete the substitute properties.
    if (this._browserBindingProperties[0] in browser) {
      for (const name of this._browserBindingProperties) {
        delete browser[name];
      }
    }

    const { uriIsAboutBlank, usingPreloadedContent } = aTab._browserParams;
    delete aTab._browserParams;
    delete browser._cachedCurrentURI;

    const panel = this.getPanel(browser);
    const uniqueId = this._generateUniquePanelID();
    panel.id = uniqueId;
    aTab.linkedPanel = uniqueId;

    // Inject the <browser> into the DOM if necessary.
    if (!panel.parentNode) {
      // NB: this appendChild call causes us to run constructors for the
      // browser element, which fires off a bunch of notifications. Some
      // of those notifications can cause code to run that inspects our
      // state, so it is important that the tab element is fully
      // initialized by this point.
      this.tabpanels.appendChild(panel);
    }

    // wire up a progress listener for the new browser object.
    const tabListener = new TabProgressListener(
      this,
      aTab,
      browser,
      uriIsAboutBlank,
      usingPreloadedContent,
    );
    const filter: any = Cc["@mozilla.org/appshell/component/browser-status-filter;1"]
      .createInstance(Ci.nsIWebProgress);
    filter.addProgressListener(tabListener, Ci.nsIWebProgress.NOTIFY_ALL!);
    browser.webProgress.addProgressListener(filter, Ci.nsIWebProgress.NOTIFY_ALL!);
    this._tabListeners.set(aTab, tabListener);
    this._tabFilters.set(aTab, filter);

    browser.droppedLinkHandler = window.handleDroppedLink;
    browser.loadURI = URILoadingWrapper.loadURI.bind(URILoadingWrapper, browser);
    browser.fixupAndLoadURIString = URILoadingWrapper.fixupAndLoadURIString.bind(
      URILoadingWrapper,
      browser,
    );

    // Most of the time, we start our browser's docShells out as inactive,
    // and then maintain activeness in the tab switcher. Preloaded about:newtab's
    // are already created with their docShell's as inactive, but then explicitly
    // render their layers to ensure that we can switch to them quickly. We avoid
    // setting docShellIsActive to false again in this case, since that'd cause
    // the layers for the preloaded tab to be dropped, and we'd see a flash
    // of empty content instead.
    //
    // So for all browsers except for the preloaded case, we set the browser
    // docShell to inactive.
    if (!usingPreloadedContent) {
      browser.docShellIsActive = false;
    }

    // If we transitioned from one browser to two browsers, we need to set
    // hasSiblings=false on both the existing browser and the new browser.
    if (this.tabs.length == 2) {
      this.tabs[0].linkedBrowser!.browsingContext!.hasSiblings = true;
      this.tabs[1].linkedBrowser!.browsingContext!.hasSiblings = true;
    } else {
      aTab.linkedBrowser.browsingContext.hasSiblings = this.tabs.length > 1;
    }

    if (aTab.userContextId) {
      browser.setAttribute("usercontextid", aTab.userContextId);
    }

    browser.browsingContext.isAppTab = aTab.pinned;

    // We don't want to update the container icon and identifier if
    // this is not the selected browser.
    if (aTab.selected) {
      updateUserContextUIIndicator(window);
    }

    // Only fire this event if the tab is already in the DOM
    // and will be handled by a listener.
    if (aTab.isConnected) {
      const evt = new CustomEvent("TabBrowserInserted", {
        bubbles: true,
        detail: { insertedOnTabCreation: aInsertedOnTabCreation },
      });
      aTab.dispatchEvent(evt);
    }
  }

  // upstream: shouldActivateDocShell@3e49d252af FIREFOX_143_0_1_RELEASE
  shouldActivateDocShell(browser?: any) { const b = browser || this.selectedBrowser; return !!(b && (b as any).docShell); }
  // upstream: updateTitlebar@38aaae9f15 FIREFOX_143_0_1_RELEASE
  updateTitlebar() {
    (this.window as any).document.title = this.getWindowTitleForBrowser(this.selectedBrowser!);
  }

}

// Modules are merged in this order; later ones win on a name clash.
const moduleMethods = [
    ["internals", internals.methods],
    ["lifecycle", lifecycle.methods],
    ["tab-crud", tabCrud.methods],
    ["browser-findbar", browserFindbar.methods],
    ["browser-swap", browserSwap.swapBrowserMethods],
    ["browser-create", browserCreate.methods],
    ["tab-misc", tabMisc.methods],
    ["tab-events", tabEvents.methods],
    ["tab-info", tabInfo.methods],
    ["browser-discard", browserDiscard.methods],
    ["title-icon", titleIcon.methods],
    ["extended", extended.methods],
    ["split-view-ops", splitViewOps.methods],
    ["tab-dedup", tabDedup.methods],
    ["tab-collection", tabCollection.methods],
    ["tab-groups", tabGroups.methods],
    ["browser-panel", browserPanel.methods],
    ["tab-keyboard", tabKeyboard.methods],
] as const;

// Build-time twin of the runtime warning in initCompat(). Each module ends in
// `satisfies` rather than a type annotation, so its member names survive as
// literal types; fold the tuple once and collect every name seen twice.
type MembersOf<T> = T extends readonly [string, infer M] ? keyof M : never;
type DuplicateMembers<Ms, Seen = never, Out = never> =
  Ms extends readonly [infer H, ...infer R]
    ? DuplicateMembers<R, Seen | MembersOf<H>, Out | (MembersOf<H> & Seen)>
    : Out;
type Duplicates = DuplicateMembers<typeof moduleMethods>;
// A duplicate shows up here as `Type true is not assignable to { duplicate: "name" }`.
const _noDuplicateMembers: [Duplicates] extends [never] ? true : { duplicate: Duplicates } = true;

/**
 * 156 で本家は tab の位置を `_tPos` から `_index` に改名した(`tab.index` はそれを読み、
 * SessionStore.restoreTab は `tab.index` が無いと投げる)。この移植は `_tPos` を書くので、
 * tab の prototype に `_index` を `_tPos` の別名として置き、どちらの版でも同じ値が見えるようにする。
 * 乗っ取る前に本家が書いた own の `_index`(最初のタブ)は、別名を隠さないよう `_tPos` に移す。
 */
function aliasTabIndex(window: any) {
  const proto = window.customElements.get("tabbrowser-tab")?.prototype;
  if (proto && !Object.getOwnPropertyDescriptor(proto, "_index")) {
    Object.defineProperty(proto, "_index", {
      configurable: true,
      get(this: any) { return this._tPos; },
      set(this: any, v: number) { this._tPos = v; },
    });
  }
  for (const tab of window.document.querySelectorAll("tab.tabbrowser-tab")) {
    if (Object.prototype.hasOwnProperty.call(tab, "_index")) {
      const v = (tab as any)._index;
      delete (tab as any)._index;
      if ((tab as any)._tPos === undefined) (tab as any)._tPos = v;
    }
  }
}

/** Up to 155 or so: the maps are readable, so carry the listener's state over on the same status filter. */
function adoptListeners(compat: TabbrowserCompat, original: any) {
  for (const tab of compat.tabs as any[]) {
    const filter = original._tabFilters.get(tab);
    const theirs = original._tabListeners.get(tab);
    if (!filter || !theirs) continue;
    filter.removeProgressListener(theirs);
    const ours = new TabProgressListener(
      compat, tab, tab.linkedBrowser, theirs.mBlank, false, theirs.mStateFlags, theirs.mRequestCount,
    );
    filter.addProgressListener(ours, Ci.nsIWebProgress.NOTIFY_ALL!);
    compat._tabListeners.set(tab, ours);
    compat._tabFilters.set(tab, filter);
    original._tabFilters.delete(tab);
    original._tabListeners.delete(tab);
    theirs.destroy();
  }
}

/**
 * Newer Firefox (162) keeps the maps in `static #tabFilters` / `#tabListeners`,
 * which only its own code can reach. The one public member that takes them off
 * is destroy(), so let it run, with a stand-in for the strip: tabContainer.destroy()
 * would take down the strip we go on using.
 */
function replacePrivateListeners(compat: TabbrowserCompat, original: any) {
  const tabs = [...(compat.tabs as any[])];
  // destroy() also unregisters each tab's open URI. The tabs stay, so keep them.
  const openURIs = new Map<any, any>();
  for (const { linkedBrowser: browser } of tabs) {
    if (!browser.registeredOpenURI) continue;
    openURIs.set(browser, browser.registeredOpenURI);
    delete browser.registeredOpenURI;
  }

  const { tabContainer } = original;
  original.tabContainer = { allTabs: tabs, destroy() {} };
  try {
    original.destroy();
  } catch (e) {
    console.error("[noraneko/tabbrowser] the original Tabbrowser did not let go:", e);
  } finally {
    original.tabContainer = tabContainer;
  }

  for (const [browser, uri] of openURIs) browser.registeredOpenURI = uri;

  for (const tab of tabs) {
    const browser = tab.linkedBrowser;
    // Nothing has loaded yet at browser-window-domcontentloaded. If something
    // has, say so the way a preloaded browser does.
    const loaded = !!browser.currentURI && browser.currentURI.spec !== "about:blank";
    const listener = new TabProgressListener(compat, tab, browser, !loaded, loaded);
    const filter: any = Cc["@mozilla.org/appshell/component/browser-status-filter;1"]
      .createInstance(Ci.nsIWebProgress);
    filter.addProgressListener(listener, Ci.nsIWebProgress.NOTIFY_ALL!);
    browser.webProgress.addProgressListener(filter, Ci.nsIWebProgress.NOTIFY_ALL!);
    compat._tabListeners.set(tab, listener);
    compat._tabFilters.set(tab, filter);
  }
}

/**
 * The original's #setupEventListeners() adds closures (DOMWindowClose,
 * DOMWillOpenModalDialog, oop-browser-crashed, ...) that cannot be removed.
 * They reach for `this.getTabForBrowser`, `this.removeTab` and so on, and that
 * instance knows only the window's first tab. Turn it into a shell whose public
 * members are ours, so they do their work for every tab, and on our state.
 */
function forwardToCompat(compat: any, original: any) {
  const ours = new Set(["constructor", "init", "destroy", "observe", "handleEvent", "updateCurrentBrowser"]);
  const names = new Set([
    ...Object.getOwnPropertyNames(original),
    ...Object.getOwnPropertyNames(Object.getPrototypeOf(original)),
  ]);
  for (const name of names) {
    if (ours.has(name) || !(name in compat)) continue;
    Object.defineProperty(original, name, {
      configurable: true,
      enumerable: true,
      get: () => (typeof compat[name] === "function" ? compat[name].bind(compat) : compat[name]),
      set: (value) => { compat[name] = value; },
    });
  }
  // Run by our own handlers; once is enough.
  original.updateCurrentBrowser = () => {};
  original.handleEvent = () => {};
  // Its WillChangeBrowserRemoteness closure unhooks a filter from its private
  // map. Ours (tab-events.ts) has the filter, so there the shell knows no tab.
  Object.defineProperty(original, "getTabForBrowser", {
    configurable: true,
    value: (browser: any) => compat._changingRemoteness.has(browser) ? undefined : compat.getTabForBrowser(browser),
  });
}

export function initCompat(window: any) {
  // Merge canonical module implementations onto the compat prototype so
  // the instance exposes full gBrowser behavior (modules may overwrite
  // lightweight shim methods defined above).
  // Later modules win on name clashes. Say so out loud instead of silently
  // shadowing an earlier implementation.
  const owner = new Map<string, string>();
  for (const [name, m] of moduleMethods) {
    for (const key of Object.keys(m)) {
      const prev = owner.get(key);
      if (prev) {
        console.warn(
          `[noraneko/tabbrowser] duplicate method \`${key}\`: ${prev} overridden by ${name}`,
        );
      }
      owner.set(key, name);
    }
    // defineProperties (not Object.assign): modules declare getters/setters
    // such as `selectedTab`, and assign would evaluate them once against the
    // module object and copy the stale value.
    try {
      Object.defineProperties(
        TabbrowserCompat.prototype,
        Object.getOwnPropertyDescriptors(m),
      );
    } catch (_) { /* best-effort merge */ }
  }

  aliasTabIndex(window);

  const compat = new TabbrowserCompat(window);
  compat._bindDomElements();
  compat._adoptExistingTabs();
  compat.init();

  // Firefox's own Tabbrowser has already run init() on this window. Take
  // over what it holds, and quiet what it still listens to.
  const original = window.gBrowser;
  if (original && original !== compat) {
    // Whoever registered before we arrived (browser-init's onLoad may have
    // run: XULBrowserWindow, TabsProgressListener, ...) registered there.
    // Share the arrays, so a later add/remove through either instance
    // lands in the same place.
    compat.mProgressListeners = original.mProgressListeners ?? compat.mProgressListeners;
    compat.mTabsProgressListeners = original.mTabsProgressListeners ?? compat.mTabsProgressListeners;

    // Its per-tab TabProgressListener would keep updating the tab through
    // that instance. Swap in ours.
    if (original._tabFilters) adoptListeners(compat, original);
    else replacePrivateListeners(compat, original);

    // init() registers the instance itself as the handler for these, so
    // they can be removed (tabbrowser.js destroy() does the same).
    const doc = window.document;
    doc.removeEventListener("keydown", original, { mozSystemGroup: true });
    doc.removeEventListener("keypress", original, { mozSystemGroup: true });
    doc.removeEventListener("visibilitychange", original);
    for (const type of [
      "framefocusrequested", "activate", "deactivate",
      "TabGroupCollapse", "TabGroupCreateByUser", "TabGrouped", "TabUngrouped",
    ]) {
      window.removeEventListener(type, original);
    }
    try { Services.obs.removeObserver(original, "contextual-identity-updated"); } catch (_) { /* not registered */ }

    if (original._switcher) {
      original._switcher.destroy();
      original._switcher = null;
    }
    forwardToCompat(compat, original);
  }
  // browser.js declares `var gBrowser` (writable, non-configurable), so
  // defineProperty is refused and plain assignment is the way to replace it.
  window.gBrowser = compat;
}
