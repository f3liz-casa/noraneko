// SPDX-License-Identifier: MPL-2.0
// Firefox の group を一つ、Firefox 自身の <setting-group> で描く。
// about:preferences の initSettingGroup と同じものを渡す: config と getSetting。
// 見出しと文言は Fluent(Firefox の訳)、色と角は nora-ui の値に置き換える(styles.ts の .nf)。

import { h } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";
import type { FirefoxHost } from "./host.ts";

export function FirefoxGroup({ host, id }: { host: FirefoxHost; id: string }) {
  const ref = useRef<HTMLElement & { config?: unknown; getSetting?: unknown; srdEnabled?: boolean }>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.getSetting = host.getSetting;
    el.srdEnabled = false;
    el.config = host.configOf(id);
  }, [host, id]);
  if (!host.has(id)) return null;
  return h("setting-group", { ref, groupid: id, class: "nf", "data-ff-group": id });
}
