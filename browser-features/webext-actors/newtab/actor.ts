// SPDX-License-Identifier: MPL-2.0

// newtab: feed privileged Activity Stream data (top sites, highlights) to the
// noraneko new tab page. It replaced the NRAboutNewTab JSActor (removed, docs/decisions/0007).
//
// Firefox ships about:newtab itself as a built-in WebExtension; this mirrors
// the "deliver privileged data to the page" half. The page assets + about:
// registration stay where they are (NoranekoStartup / chrome://noraneko-newtab).
//
// 特権の無いページに渡すもの(docs/decisions/0009):
//   topSites / highlights  よく見るサイトと、さっきの続き
//   engine                 既定の検索エンジンの名前(さがすは search() で既定のエンジンに任せる)
//   prefs                  縁側の光(noraneko.newtab.light)と、昼寝するねこ(noraneko.newtab.cat)
//   closed                 閉じたタブ。restore() で、戻る履歴も読んでいた所もそのまま開き直す(docs/decisions/0012)
//   own                    ページが覚えておくもの(ピン・メモ・壁紙・見せるまとまり)。about:newtab は
//                          system principal で localStorage が使えないので、profile の file に置く
//   locales                Gecko の requestedLocales(ページの言葉を合わせる)

import {
  defineContent,
  defineParent,
  type ActorMeta,
} from "../_shared/defineActor.ts";

export const meta: ActorMeta = {
  id: "about-newtab@noraneko.app",
  version: "1.0.0",
  namespace: "noraNewTab",
  matches: ["about:home*", "about:welcome", "about:newtab*"],
  runAt: "document_start",
};

const SETTINGS_URL = "about:nora:settings#newtab";

type Prefs = { light: boolean; cat: boolean };

function readPrefs(): Prefs {
  return {
    light: Services.prefs.getBoolPref("noraneko.newtab.light", true),
    cat: Services.prefs.getBoolPref("noraneko.newtab.cat", true),
  };
}

/** 162 で Services.search が無くなり、SearchService.sys.mjs から読む形になった。前の版は Services.search のまま */
function searchService(): any {
  return (Services as any).search ??
    ChromeUtils.importESModule("moz-src:///toolkit/components/search/SearchService.sys.mjs").SearchService;
}

/** ページが覚えてよい鍵。前の localStorage の鍵と同じ名前 */
const OWN_KEYS = ["np_links_v1", "np_note_v1", "np_bg_v1", "np_bg_random_v1", "np_sections_v1"];
type Own = Record<string, unknown>;

const ownPath = () => PathUtils.join(PathUtils.profileDir, "noraneko-newtab.json");

async function readOwn(): Promise<Own> {
  if (!(await IOUtils.exists(ownPath()))) return {};
  return (await IOUtils.readJSON(ownPath())) as Own;
}

// 窓が二つあっても、読んで足して書くのは一つずつ
const queue: { last: Promise<unknown> } = { last: Promise.resolve() };

export interface ClosedTab {
  id: number;
  /** 閉じた窓の中のタブなら、その窓の番号 */
  from: number | null;
  url: string;
  title: string;
  favicon?: string;
  /** 閉じた時刻(ms) */
  date: number;
}

const CLOSED_MAX = 8;

/** SessionStore は窓が持っているものを借りる(file の置き場は Firefox の版で動く) */
const browserWindow = () => Services.wm.getMostRecentWindow("navigator:browser") as any;

function closedTabs(): ClosedTab[] {
  const { SessionStore } = browserWindow();
  const all = [
    ...SessionStore.getClosedTabData({ private: false, closedTabsFromAllWindows: true }),
    ...SessionStore.getClosedTabDataFromClosedWindows(),
  ];
  return all
    .map((tab: any): ClosedTab => {
      const { entries = [], index = entries.length } = tab.state ?? {};
      const entry = entries[Math.min(Math.max(index - 1, 0), entries.length - 1)];
      return {
        id: tab.closedId,
        from: tab.sourceClosedId ?? null,
        url: entry?.url ?? "",
        title: tab.title || entry?.title || "",
        favicon: /^data:image\//.test(tab.image ?? "") ? tab.image : undefined,
        date: tab.closedAt ?? 0,
      };
    })
    .filter((tab) => /^https?:/.test(tab.url))
    .sort((a, b) => b.date - a.date)
    .slice(0, CLOSED_MAX);
}

async function engineName(): Promise<string | null> {
  try {
    return (await searchService().getDefault())?.name ?? null;
  } catch {
    return null;
  }
}

export const parent = defineParent({
  async getData(): Promise<{
    topSites: unknown[];
    highlights: unknown[];
    engine: string | null;
    prefs: Prefs;
    locales: string[];
    closed: ClosedTab[];
    own: Own | null;
  }> {
    const safely = async <T>(what: string, f: () => T | Promise<T>, otherwise: T): Promise<T> => {
      try {
        return await f();
      } catch (e) {
        console.error(`[noraneko] newtab: ${what}:`, e);
        return otherwise;
      }
    };
    const rest = {
      closed: await safely("closed tabs", closedTabs, []),
      // null = 読めなかった。ページは覚えたことにせず、上書きもしない
      own: await safely<Own | null>("own", () => queue.last.then(readOwn), null),
      engine: await engineName(),
      prefs: readPrefs(),
      locales: [...(Services.locale.requestedLocales ?? [])] as string[],
    };
    try {
      const { NewTabUtils } = ChromeUtils.importESModule(
        "resource://gre/modules/NewTabUtils.sys.mjs",
      );
      const [topSites, highlights] = await Promise.all([
        NewTabUtils.activityStreamLinks.getTopSites({
          withFavicons: true,
          numItems: 16,
        }),
        NewTabUtils.activityStreamLinks.getHighlights({
          withFavicons: true,
          numItems: 16,
        }),
      ]);
      return { topSites: topSites ?? [], highlights: highlights ?? [], ...rest };
    } catch (e) {
      console.error("[noraneko] newtab: failed to load data:", e);
      return { topSites: [], highlights: [], ...rest };
    }
  },

  /** ページのものを一つ覚える */
  async remember(key: string, value: unknown): Promise<void> {
    if (!OWN_KEYS.includes(key)) throw new Error(`newtab: unknown key ${key}`);
    const write = queue.last.then(async () => {
      const own = await readOwn();
      await IOUtils.writeJSON(ownPath(), { ...own, [key]: value }, { tmpPath: `${ownPath()}.tmp` });
    });
    queue.last = write.catch(() => {});
    return write;
  },

  /**
   * 閉じたタブを、いまの新しいタブと入れ替わりに開き直す。押した場所に出る。
   * (Firefox は閉じたときの番号の所へ戻すので、そのままだと帯の遠くに出る)
   * 固定してあったタブと、人が作ったグループのタブは、もとの居場所へ。
   */
  restore(id: number, from: number | null): void {
    const win = browserWindow();
    const { gBrowser, SessionStore } = win;
    const here = gBrowser.selectedTab;
    const tab = from === null
      ? SessionStore.undoCloseById(Number(id), false, win)
      : SessionStore.undoClosedTabFromClosedWindow({ sourceClosedId: Number(from) }, Number(id), win);
    if (!tab || tab === here) return;
    if (!tab.pinned && !tab.group) gBrowser.moveTabAfter(tab, here);
    const isNewTab = /^about:(newtab|home)/.test(here.linkedBrowser.currentURI.spec);
    if (isNewTab && !here.pinned && !here.linkedBrowser.canGoBack) gBrowser.removeTab(here);
  },

  /** 既定の検索エンジンで、さがす URL を作る(Google に決め打ちしない) */
  async searchUrl(query: string): Promise<string | null> {
    try {
      const engine = await searchService().getDefault();
      return engine?.getSubmission(String(query))?.uri?.spec ?? null;
    } catch (e) {
      console.error("[noraneko] newtab: search failed:", e);
      return null;
    }
  },

  /** 歯車の「ねこと光は設定で」から、設定の新しいタブの節を開く */
  openSettings(): void {
    const win = Services.wm.getMostRecentWindow("navigator:browser") as any;
    win.gBrowser.selectedTab = win.gBrowser.addTab(SETTINGS_URL, {
      relatedToCurrent: true,
      triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal(),
    });
  },
});

export const content = defineContent<typeof parent>((parent) => {
  // 渡すのは二度: DOMContentLoaded のあと(今までどおり)と、ページが「受け口ができた」と言ってきたとき。
  // ページ(Preact)の受け口は描画のあとにできるので、早く届いたデータは誰にも拾われず、
  // タイルが灰色の枠のまま残ることがあった(先読みされた新しいタブで起きやすい)。
  let last: unknown = null;
  let loading: Promise<void> | null = null;
  const send = () =>
    window.dispatchEvent(
      new window.CustomEvent("noranekoNewtabData", { detail: last }),
    );
  const load = () =>
    (loading ??= parent.getData().then((data) => {
      last = data;
      loading = null;
      send();
    }));
  window.addEventListener("DOMContentLoaded", () => load());
  window.addEventListener("noranekoNewtabRequest", () => {
    if (last) send();
    else load();
  });
  // さがす: ページは言葉(文字列)だけを渡す。URL はここで既定のエンジンから作り、ここで開く
  window.addEventListener("noranekoNewtabSearch", (e: Event) => {
    const q = (e as CustomEvent).detail;
    if (typeof q !== "string" || !q.trim()) return;
    parent.searchUrl(q).then((url) => {
      if (url) window.location.href = url;
    });
  });
  // 先読みされた頁は、見えたときにはもう古い。見えたら読み直す
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) load();
  });
  window.addEventListener("noranekoNewtabRemember", (e: Event) => {
    const { key, value } = (e as CustomEvent).detail ?? {};
    parent.remember(key, value).catch((err) => console.error("[noraneko] newtab: could not save:", err));
  });
  window.addEventListener("noranekoNewtabRestore", (e: Event) => {
    const { id, from } = (e as CustomEvent).detail ?? {};
    if (typeof id === "number") parent.restore(id, typeof from === "number" ? from : null);
  });
  window.addEventListener("noranekoNewtabOpenSettings", () => parent.openSettings());
});
