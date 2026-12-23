// SPDX-License-Identifier: MPL-2.0
// 同じ束から二つの頁が出る。どちらかは URL が決める:
//
//   about:nora:settings   ねこにどう振る舞ってほしいか(Settings.tsx)
//   about:nora:drops      棚、入っているもの、registry(Drops.tsx)
//
// 二つは一つのレールでつながる(rail.ts)。色と形は nora-ui、ページの色は 設定 = 空、Drops = 若葉。
import { render } from "preact";
import { mountUi } from "@nora/shared/nora-ui/tokens.ts";
import { applyLang } from "@nora/shared/nora-ui/i18n/mod.ts";
import { Settings } from "./Settings.tsx";
import { Drops } from "./Drops.tsx";
import { mountStyles } from "./styles.ts";

const root = document.getElementById("app");
if (root) {
  const drops = location.href.includes("nora:drops") ||
    // 古いリンク(about:nora:settings#drop=<uuid>)も drops の頁で受ける
    new URLSearchParams(location.hash.slice(1)).has("drop");
  mountUi(drops ? "drops" : "settings");
  applyLang();
  mountStyles();
  render(drops ? <Drops /> : <Settings />, root);
  // about:nora:settings#newtab のように節の名前で来たら、そこへ(新しいタブの歯車から来る)
  const at = location.hash.slice(1);
  if (!drops && /^[a-z]+$/.test(at)) document.getElementById(at)?.scrollIntoView({ block: "start" });
}
