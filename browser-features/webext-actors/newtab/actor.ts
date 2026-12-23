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
  }> {
    const rest = {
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
  window.addEventListener("noranekoNewtabOpenSettings", () => parent.openSettings());
});
