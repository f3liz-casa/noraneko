// SPDX-License-Identifier: MPL-2.0
// Firefox の設定を、about:nora:settings の中に Firefox 自身の部品で出す。
//
// about:preferences は設定を宣言で持っている(162):
//   config/*.mjs           Preferences.addSetting で一つずつ、SettingGroupManager.registerGroups でまとまりに
//   <setting-group>        まとまりを一つ描く部品。config と getSetting を渡せば動く
//   preferences.ftl など   文言は Fluent
//
// ここではそれを写さずに、その場で読む。読むものの名前も about:preferences 自身から取る:
//   preferences.xhtml      どの ftl と、どの部品(widgets/*)と、その css を読んでいるか
//   preferences.js/main.js どの config/*.mjs を読んでいるか
// 取れなかったときだけ、下の FALLBACK_* を使う(162 で確かめた名前)。
//
// config は about:preferences の窓の global を少し当てにしている。ここで穴を埋める(shimGlobals)。
// 埋めるのは「押したときに呼ばれるもの」がほとんどで、凝ったものは about:preferences の該当の頁を開いて渡す。
//
// system principal の親 process で開く頁なので(NoranekoStartup の CustomAboutPage)、
// ChromeUtils / Services / topChromeWindow に触れる。無い環境(vite で単体表示)では何もしない。

import { DRAWN, HIDDEN, HIDDEN_ROWS, SKIP_MODULES, UNSENT_ROWS } from "./groups.ts";
import { type FirefoxPart, PLACED, TAKEN } from "../chapters.ts";

declare const ChromeUtils: any;
declare const Services: any;
declare const Ci: any;
declare const Cc: any;

const PREFS_XHTML = "chrome://browser/content/preferences/preferences.xhtml";
const PREFS_SCRIPTS = [
  "chrome://browser/content/preferences/preferences.js",
  "chrome://browser/content/preferences/main.js",
];
const CONFIG_RE = /chrome:\/\/browser\/content\/preferences\/config\/[\w.-]+\.mjs/g;
const NOT_A_PANE = ["SettingGroupManager.mjs", "SettingPaneManager.mjs", "LegacyPaneMappings.mjs", "default-browser.mjs"];

const FALLBACK_FTL = [
  "branding/brand.ftl",
  "browser/browser.ftl",
  "browser/preferences/preferences.ftl",
  "browser/preferences/fonts.ftl",
  "browser/preferences/languages.ftl",
  "browser/preferences/permissions.ftl",
  "browser/search.ftl",
  "browser/translations.ftl",
  "toolkit/global/mozPageHeader.ftl",
];
const FALLBACK_WIDGETS = [
  "chrome://browser/content/preferences/widgets/setting-group.mjs",
  "chrome://browser/content/preferences/widgets/setting-control.mjs",
];
const FALLBACK_CSS = [
  "chrome://browser/content/preferences/widgets/setting-group.css",
  "chrome://browser/content/preferences/widgets/setting-control.css",
];
const FALLBACK_MODULES = [
  "appearance",
  "accessibility",
  "tabs-browsing",
  "home-startup",
  "search",
  "downloads",
  "languages",
  "translations",
  "privacy",
  "permissions-data",
  "notifications",
  "containers",
].map((m) => `chrome://browser/content/preferences/config/${m}.mjs`);

/** 裏に出す、読み込みの結果 */
export interface FirefoxReport {
  /** 読めた config */
  loaded: string[];
  /** 読めなかった config と、その理由 */
  failed: { module: string; reason: string }[];
  /** about:preferences 自身から名前を取れたか(false なら FALLBACK_* を使った) */
  followed: boolean;
  /** 読み込んで、置き場の決まっていない group(上流で増えたもの) */
  unplaced: string[];
  /** 置き場はあるのに、見つからない group と、group.行(上流で名前が変わった・消えたもの) */
  missing: string[];
  /** 作り直し中(inProgress)で、今の Firefox では出さない group */
  inProgress: string[];
}

/** group の中の一行(Firefox の訳で) */
export interface FirefoxItem {
  /** Setting の名前。画面では #setting-control-<id> */
  id: string;
  label: string;
  desc: string;
  /** 選べるもの(「ダーク」「コンパクト」など) */
  options: string[];
}

export interface FirefoxHost {
  /** その group を描けるか(登録されていて、作り直し中でない) */
  has(id: string): boolean;
  /** <setting-group> に渡すもの。head が null なら Firefox の見出しを外す(題はこちらで付ける) */
  configOf(part: FirefoxPart, head: Head | null): unknown;
  getSetting(id: string): unknown;
  /** pref でない所から値を読む行(既定のズームなど)は、よそで変わっても気づかない。読み直させる */
  refresh(id: string): void;
  /** group の見出しと説明(Firefox の訳)。見出しの無い group は null */
  headOf(id: string): Text | null;
  /** その分の説明と選べるもの、中の行。いま隠れている行は出さず、一つも見えなければ null。さがすときに使う(find/features.ts) */
  itemsOf(part: FirefoxPart): Promise<{ desc: string; options: string[]; items: FirefoxItem[] } | null>;
  report: FirefoxReport;
}

export type Text = { label: string; desc: string };
/** 一枚の頭。text があれば、Firefox の見出しと説明の代わりに */
export type Head = { icon: string; text?: Text };

/** Fluent の一つを、見出しと説明に。<a> などの印と、埋められなかった {$名前} は除く */
export function textOf(m: { value?: string | null; attributes?: { name: string; value: string }[] | null } | null): Text {
  const attr = (name: string) => m?.attributes?.find((a) => a.name === name)?.value;
  const plain = (s?: string | null) => (s ?? "").replace(/<[^>]*>|\{[^}]*\}/g, "").replace(/\s+/g, " ").trim();
  return { label: plain(m?.value ?? attr("label")), desc: plain(attr("description")) };
}

/** config の木を、行と選べるものに分ける。親が隠れていれば、中も隠れている */
export function rowsOf(config: any, visible: (id: string) => boolean): { rows: any[]; options: any[] } {
  const rows: any[] = [];
  const options: any[] = [];
  const walk = (parent: any, own: any[]) => {
    for (const c of [...(parent.items ?? []), ...(parent.options ?? [])]) {
      if (c.hidden || (c.id && !visible(c.id))) continue;
      const mine: any[] = [];
      if (c.id) rows.push({ config: c, options: mine });
      else own.push(c);
      // 名前の無い行(選べるものだけの行)の中身は、まとまりのもの
      walk(c, c.id && c.l10nId ? mine : own);
    }
  };
  walk(config, options);
  return { rows, options };
}

/**
 * group の config から、その一枚に載せる行だけを残す。rows が無ければ、よその一枚が取った行(taken)を除いた残り。
 * hidden は中の行ごと、unwrapped はその行だけを外す(中の行は、一段上に出す)
 */
export function pickRows(config: any, rows: string[] | undefined, taken: string[], hidden: string[] = HIDDEN_ROWS, unwrapped: string[] = []): any {
  const drawn = (o: any) => (DRAWN[o.id] ? { ...o, controlAttrs: { ...o.controlAttrs, imagesrc: DRAWN[o.id] } } : o);
  const shown = (items: any[]): any[] =>
    items.flatMap((i) => (hidden.includes(i.id) ? [] : unwrapped.includes(i.id) ? shown(i.items ?? []) : [i]));
  const prune = (c: any): any => ({
    ...c,
    ...(c.items && { items: shown(c.items).map(prune) }),
    ...(c.options && { options: c.options.map(drawn) }),
  });
  const items = (config.items ?? []).filter((i: any) => (rows ? rows.includes(i.id) : !taken.includes(i.id)));
  return prune({ ...config, items });
}

/** こちらで題を付けるときに、Firefox の見出しを外す。中身が見出しの付いた一まとまりだけなら、その見出しも */
export function untitled(config: any): any {
  const { l10nId: _name, headingLevel: _level, iconSrc: _icon, supportPage: _help, ...body } = config;
  const [only, ...others] = body.items;
  return only?.control === "moz-fieldset" && !others.length ? { ...body, items: only.items } : body;
}

/** 見出しを持っているのは、group か、その一行目(アドレスバーなど) */
const headIn = (config: any): any => (config?.l10nId ? config : config?.items?.[0]?.headingLevel ? config.items[0] : null);

/** 見出しの絵と、あれば題と説明を替える。「詳細情報」の行き先や、中の行は Firefox のまま */
export function headed(config: any, { icon, text }: Head): any {
  const head = headIn(config);
  if (!head) return config;
  const next = { ...head, iconSrc: icon };
  if (text) {
    delete next.l10nId;
    next.controlAttrs = { ...head.controlAttrs, ".label": text.label, ".description": text.desc };
  }
  return head === config ? next : { ...config, items: [next, ...config.items.slice(1)] };
}

const short = (uri: string) => uri.slice(uri.lastIndexOf("/") + 1);

/** preferences.js / main.js の本文から、読んでいる config/*.mjs を(読む順に、重ねずに) */
export function configModulesFrom(scripts: string[]): string[] {
  return [...new Set(scripts.flatMap((s) => s.match(CONFIG_RE) ?? []))].filter((u) => !NOT_A_PANE.includes(short(u)));
}

function importHere(uri: string): any {
  return ChromeUtils.importESModule(uri, { global: "current" });
}

async function readText(uri: string): Promise<string | null> {
  try {
    const r = await fetch(uri);
    return r.ok ? await r.text() : null;
  } catch {
    return null;
  }
}

/** preferences.xhtml の <link> と <script type="module"> から、読むものの名前を取る */
export function readHead(xhtml: string) {
  const ftl: string[] = [];
  const css: string[] = [];
  const widgets: string[] = [];
  for (const m of xhtml.matchAll(/<(link|script)\b([^>]*)>/g)) {
    const attrs = Object.fromEntries([...m[2].matchAll(/([\w-]+)\s*=\s*"([^"]*)"/g)].map((a) => [a[1], a[2]]));
    if (m[1] === "link" && attrs.rel === "localization" && attrs.href) ftl.push(attrs.href);
    // 部品の css だけ。common.css などは頁全体の見た目を変えるので読まない(色は nora-ui が持つ)
    if (m[1] === "link" && attrs.rel === "stylesheet" && attrs.href?.includes("/preferences/widgets/")) css.push(attrs.href);
    if (m[1] === "script" && attrs.type === "module" && attrs.src?.includes("/preferences/widgets/setting-")) widgets.push(attrs.src);
  }
  return { ftl, css, widgets };
}

export function openPrefs(category?: string) {
  const win = (window as any).browsingContext?.topChromeWindow;
  const url = "about:preferences" + (category ? "#" + category : "");
  if (win?.openTrustedLinkIn) win.openTrustedLinkIn(url, "tab");
  else location.href = url;
}

/** about:preferences の窓にある global のうち、config が当てにするもの */
function shimGlobals(Preferences: any) {
  const w = window as any;
  const lazy = (name: string, get: () => unknown) => {
    if (name in w) return;
    Object.defineProperty(w, name, { configurable: true, get() {
      const v = get();
      Object.defineProperty(w, name, { configurable: true, value: v });
      return v;
    } });
  };

  // preferences.js と utilityOverlay.js が窓の global に並べている module。
  // 足りないと、当てにしている config(privacy、home-startup、languages など)が読み込みの途中で落ちる
  const modules: Record<string, string> = {
    ContextualIdentityService: "moz-src:///toolkit/components/contextualidentity/ContextualIdentityService.sys.mjs",
    DownloadUtils: "resource://gre/modules/DownloadUtils.sys.mjs",
    ExperimentAPI: "resource://nimbus/ExperimentAPI.sys.mjs",
    ExtensionPreferencesManager: "resource://gre/modules/ExtensionPreferencesManager.sys.mjs",
    ExtensionSettingsStore: "resource://gre/modules/ExtensionSettingsStore.sys.mjs",
    FileUtils: "resource://gre/modules/FileUtils.sys.mjs",
    FirefoxRelay: "resource://gre/modules/FirefoxRelay.sys.mjs",
    HomePage: "resource:///modules/HomePage.sys.mjs",
    LangPackMatcher: "moz-src:///intl/locale/LangPackMatcher.sys.mjs",
    LoginHelper: "resource://gre/modules/LoginHelper.sys.mjs",
    OSKeyStore: "resource://gre/modules/OSKeyStore.sys.mjs",
    SelectionChangedMenulist: "resource:///modules/SelectionChangedMenulist.sys.mjs",
    ShellService: "moz-src:///browser/components/shell/ShellService.sys.mjs",
    ShortcutUtils: "resource://gre/modules/ShortcutUtils.sys.mjs",
    SiteDataManager: "resource:///modules/SiteDataManager.sys.mjs",
    TransientPrefs: "resource:///modules/TransientPrefs.sys.mjs",
    UIState: "resource://services-sync/UIState.sys.mjs",
    UpdateUtils: "resource://gre/modules/UpdateUtils.sys.mjs",
  };
  for (const [name, url] of Object.entries(modules)) {
    lazy(name, () => ChromeUtils.importESModule(url)[name]);
  }
  w.getShellService ??= () => w.ShellService;
  // home-startup の config は、窓の Preferences を受け取って使う
  w.Preferences ??= Preferences;

  // <setting-group> は、自分より後に登録された group をこれで受け取る(main.js の initSettingGroup と同じことを短く)
  w.initSettingGroup ??= (id: string) => {
    for (const g of Array.from(document.querySelectorAll<any>(`setting-group[groupid="${id}"]`))) {
      g.getSetting = Preferences.getSetting.bind(Preferences);
      g.srdEnabled = false;
      g.config = w.__noraSettingGroups?.get(id);
    }
  };

  // 別の頁へ: about:preferences の該当の頁を、新しいタブで開く
  w.gotoPref ??= (category?: string) => openPrefs(category);

  // 小窓: このタブの上に、Firefox と同じ小窓の仕組みで開く。無ければ about:preferences へ
  lazy("gSubDialog", () => ({
    open(url: string, opts: any = {}, ...args: unknown[]) {
      try {
        const win = w.browsingContext.topChromeWindow;
        const box = win.gBrowser.getTabDialogBox(w.browsingContext.embedderElement);
        return box.getTabDialogManager().open(url, opts, ...args);
      } catch (e) {
        console.error("[noraneko settings] 小窓を開けなかったので about:preferences へ", url, e);
        openPrefs();
      }
    },
  }));

  // about:preferences の頁ごとの object(gMainPane など)。呼ばれたら about:preferences に任せる
  for (const pane of ["gMainPane", "gPrivacyPane", "gSearchPane", "gHomePane", "gContainersPane"]) {
    w[pane] ??= new Proxy({}, { get: () => () => openPrefs() });
  }

  lazy("NimbusFeatures", () => ChromeUtils.importESModule("resource://nimbus/ExperimentAPI.sys.mjs").NimbusFeatures);

  // main.js と同じ判定(AI の機能を見せるか)
  w.canShowAiFeature ??= (feature: any, fallback: any) =>
    feature?.value != "blocked" && !(feature?.value == "default" && fallback?.value == "blocked");

  // preferences.js の再起動の確認を、短く
  w.CONFIRM_RESTART_PROMPT_RESTART_NOW ??= 0;
  w.CONFIRM_RESTART_PROMPT_CANCEL ??= 1;
  w.CONFIRM_RESTART_PROMPT_RESTART_LATER ??= 2;
  w.confirmRestartPrompt ??= async (enable: boolean, defaultIndex: number, revertAsCancel: boolean, later: boolean) => {
    const [msg, title, ok, revert, laterText] = await (document as any).l10n.formatValues([
      { id: enable ? "feature-enable-requires-restart" : "feature-disable-requires-restart" },
      { id: "should-restart-title" },
      { id: "should-restart-ok" },
      { id: "cancel-no-restart-button" },
      { id: "restart-later" },
    ]);
    const p = Services.prompt;
    let flags = p.BUTTON_POS_0 * p.BUTTON_TITLE_IS_STRING +
      p.BUTTON_POS_1 * (revertAsCancel ? p.BUTTON_TITLE_IS_STRING : p.BUTTON_TITLE_CANCEL);
    if (later) flags += p.BUTTON_POS_2 * p.BUTTON_TITLE_IS_STRING;
    flags += [p.BUTTON_POS_0_DEFAULT, p.BUTTON_POS_1_DEFAULT, p.BUTTON_POS_2_DEFAULT][defaultIndex] ?? 0;
    const res = await p.asyncConfirmEx(w.browsingContext, Ci.nsIPrompt.MODAL_TYPE_CONTENT, title, msg, flags,
      ok, revertAsCancel ? revert : null, later ? laterText : null, null, {});
    let i = res.get("buttonNumClicked");
    if (i == 0) {
      const cancel = Cc["@mozilla.org/supports-PRBool;1"].createInstance(Ci.nsISupportsPRBool);
      Services.obs.notifyObservers(cancel, "quit-application-requested", "restart");
      if (cancel.data) i = 1;
    }
    return i;
  };

  // config は pref を Preferences.add してから Setting に使う決まり。
  // about:preferences では main.js が先に足しているものがある。足し忘れは、今の型で足す
  const addSetting = Preferences.addSetting.bind(Preferences);
  Preferences.addSetting = (config: any) => {
    if (config?.pref && !Preferences.get(config.pref)) {
      const t = Services.prefs.getPrefType(config.pref);
      const type = t === Services.prefs.PREF_INT ? "int" : t === Services.prefs.PREF_STRING ? "string" : "bool";
      Preferences.add({ id: config.pref, type });
    }
    return addSetting(config);
  };

  // main.js が持つ、ほかの config が deps に使う Setting(AI の機能の on/off)
  const base: [string, string][] = [
    ["aiControlDefault", "browser.ai.control.default"],
    ["aiControlTranslations", "browser.ai.control.translations"],
    ["aiControlPdfjsAltText", "browser.ai.control.pdfjsAltText"],
    ["aiControlSmartTabGroups", "browser.ai.control.smartTabGroups"],
    ["aiControlLinkPreviews", "browser.ai.control.linkPreviewKeyPoints"],
    ["aiControlSidebarChatbot", "browser.ai.control.sidebarChatbot"],
    ["aiControlSmartWindow", "browser.ai.control.smartWindow"],
    ["chatbotProvider", "browser.ml.chat.provider"],
    ["privateBrowsingAutoStart", "browser.privatebrowsing.autostart"],
  ];
  for (const [id, pref] of base) {
    if (!Preferences.getSetting(id)) Preferences.addSetting({ id, pref });
  }
  // これも main.js が持つ。押したら about:preferences に任せる
  if (!Preferences.getSetting("connectionSettings")) {
    Preferences.addSetting({ id: "connectionSettings", onUserClick: () => openPrefs("privacy") });
  }
}

let started: Promise<FirefoxHost | null> | null = null;

/** 一度だけ読む。無い環境では null */
export function loadFirefoxSettings(): Promise<FirefoxHost | null> {
  started ??= load();
  return started;
}

async function load(): Promise<FirefoxHost | null> {
  if (typeof ChromeUtils === "undefined") return null;

  // 1. about:preferences が何を読んでいるか
  const xhtml = await readText(PREFS_XHTML);
  const head = xhtml ? readHead(xhtml) : null;
  const scripts = (await Promise.all(PREFS_SCRIPTS.map(readText))).filter((s): s is string => !!s);
  const fromScripts = configModulesFrom(scripts);
  const followed = !!head?.ftl.length && !!head.widgets.length && fromScripts.length > 0;

  const ftl = head?.ftl.length ? head.ftl : FALLBACK_FTL;
  const css = head?.css.length ? head.css : FALLBACK_CSS;
  const widgets = head?.widgets.length ? head.widgets : FALLBACK_WIDGETS;
  const modules = (fromScripts.length ? fromScripts : FALLBACK_MODULES).filter((u) => !SKIP_MODULES.includes(short(u)));

  // 2. 文言と部品の見た目
  (document as any).l10n?.addResourceIds(ftl);
  for (const href of css) {
    if (document.querySelector(`link[href="${href}"]`)) continue;
    const l = document.createElement("link");
    l.rel = "stylesheet";
    l.href = href;
    document.head.append(l);
  }

  // 3. 部品と、設定の置き場(config と同じ module を共有するため、同じ global に読む)
  const { Preferences } = importHere("chrome://global/content/preferences/Preferences.mjs");
  const { SettingGroupManager } = importHere("chrome://browser/content/preferences/config/SettingGroupManager.mjs");
  Preferences.forceEnableInstantApply();
  (window as any).__noraSettingGroups = SettingGroupManager;
  shimGlobals(Preferences);

  const registered: string[] = [];
  const stop = SettingGroupManager.onRegister((id: string) => registered.push(id));

  const failed: FirefoxReport["failed"] = [];
  for (const w of widgets) {
    try {
      importHere(w);
    } catch (e) {
      failed.push({ module: short(w), reason: String(e) });
    }
  }
  const loaded: string[] = [];
  for (const m of modules) {
    try {
      importHere(m);
      loaded.push(short(m));
    } catch (e) {
      console.error("[noraneko settings] Firefox の設定を読めなかった", m, e);
      failed.push({ module: short(m), reason: String(e) });
    }
  }
  stop();

  // 4. 何が出せて、何がずれているか
  const redesign = Services.prefs.getBoolPref("browser.settings-redesign.enabled", false);
  const inProgress = registered.filter((id) => (SettingGroupManager.get(id) as any)?.inProgress && !redesign);
  const can = (id: string) => SettingGroupManager.has(id) && !inProgress.includes(id);

  const visible = async (sid: string): Promise<boolean> => {
    try {
      const setting = Preferences.getSetting(sid);
      // あとから決まるもの(AsyncSetting)は、決まるまで「見える」と答えるので、じかに聞く
      const later = setting?.config?.asyncSetting;
      return later ? (await later.visible()) !== false : setting?.visible !== false;
    } catch {
      return false; // 見えるかどうかを決められないものは、連れていけない
    }
  };
  // Mozilla 自身が建てたものだけが、利用データを送る(TelemetrySend.sys.mjs と、Glean の disable_upload)
  const { AppConstants } = ChromeUtils.importESModule("resource://gre/modules/AppConstants.sys.mjs" as any) as any;
  const unsent = AppConstants.MOZILLA_OFFICIAL ? [] : UNSENT_ROWS;
  const rowsIn = ({ group, rows }: FirefoxPart): any => pickRows(SettingGroupManager.get(group), rows, TAKEN[group] ?? [], HIDDEN_ROWS, unsent);

  // 見出しの訳は、先にまとめて引いておく
  const named = PLACED.filter(can).map((id) => [id, headIn(SettingGroupManager.get(id))?.l10nId]).filter(([, l10n]) => l10n);
  const texts = await (document as any).l10n.formatMessages(named.map(([, id]) => ({ id })));
  const heads = new Map<string, Text>(named.map(([id], i) => [id, textOf(texts[i])]));

  return {
    has: can,
    configOf: (part, head) => (head ? headed(rowsIn(part), head) : untitled(rowsIn(part))),
    getSetting: (id) => Preferences.getSetting(id),
    refresh: (id) => Preferences.getSetting(id)?.config?.refresh?.(),
    headOf: (id) => (heads.get(id)?.label ? heads.get(id)! : null),
    itemsOf: async (part) => {
      const config = rowsIn(part);
      const all = rowsOf(config, () => true);
      const ids = [...all.rows.map((r) => r.config), ...all.rows.flatMap((r) => r.options), ...all.options].map((c) => c.id).filter(Boolean);
      const seen = new Set((await Promise.all(ids.map(async (id) => ((await visible(id)) ? id : null)))).filter(Boolean));
      const { rows, options } = rowsOf(config, (id) => seen.has(id));
      if (config.hidden || !rows.length) return null;
      const read = async (configs: any[]): Promise<Text[]> => {
        const ids = configs.map((c) => (c.l10nId ? { id: c.l10nId, args: c.l10nArgs } : null));
        const found = await (document as any).l10n.formatMessages(ids.filter(Boolean));
        return ids.map((i) => (i ? textOf(found.shift()) : { label: "", desc: "" }));
      };
      const labels = (texts: Text[]) => texts.map((x) => x.label).filter(Boolean);
      const [self] = await read([config]);
      const texts = await read(rows.map((r) => r.config));
      return {
        desc: self.desc,
        options: labels(await read(options)),
        items: await Promise.all(rows.map(async (r, i) => ({ id: r.config.id, ...texts[i], options: labels(await read(r.options)) }))),
      };
    },
    report: {
      loaded,
      failed,
      followed,
      unplaced: registered.filter((id) => !PLACED.includes(id) && !HIDDEN.includes(id)),
      missing: [
        ...PLACED.filter((id) => !SettingGroupManager.has(id)),
        ...Object.entries(TAKEN).filter(([g]) => SettingGroupManager.has(g)).flatMap(([g, rows]) => {
          const there = (SettingGroupManager.get(g) as any).items.map((i: any) => i.id);
          return rows.filter((r) => !there.includes(r)).map((r) => `${g}.${r}`);
        }),
      ],
      inProgress,
    },
  };
}
