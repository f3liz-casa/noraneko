// SPDX-License-Identifier: MPL-2.0

// newtab: feed privileged Activity Stream data (top sites, highlights) to the
// noraneko new tab page. It replaced the NRAboutNewTab JSActor (removed, docs/decisions/0007).
//
// Firefox ships about:newtab itself as a built-in WebExtension; this mirrors
// the "deliver privileged data to the page" half. The page assets + about:
// registration stay where they are (NoranekoStartup / chrome://noraneko-newtab).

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

export const parent = defineParent({
  async getData(): Promise<{ topSites: unknown[]; highlights: unknown[] }> {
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
      return { topSites: topSites ?? [], highlights: highlights ?? [] };
    } catch (e) {
      console.error("[noraneko] newtab: failed to load data:", e);
      return { topSites: [], highlights: [] };
    }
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
});
