// SPDX-License-Identifier: MPL-2.0
// Drops の頁が話す相手。ふつうは noraneko の Drops.sys.mjs、見本のときは lib/sample.ts。
// 頁を開いたときに一度だけ決める(途中で入れ替わると、入れたものがどちらにあるか分からなくなる)。

import { dropsApi, readBool } from "./privileged.ts";
import type { DropsApi } from "./privileged.ts";
import { sampleApi } from "./sample.ts";

export const SAMPLE_PREF = "noraneko.drops.sample";

const wanted = (() => {
  if (!readBool(SAMPLE_PREF, false)) return null;
  const m = /(?:^|[#&])sample(?:=(empty|offline|mismatch))?(?:&|$)/.exec(location.hash);
  return m ? ((m[1] ?? "") as "" | "empty" | "offline" | "mismatch") : null;
})();

/** 見本の棚か(頁の頭に「見本」と出す) */
export const sample = wanted !== null;

export const drops: DropsApi | null = wanted !== null ? sampleApi(wanted) : dropsApi;
