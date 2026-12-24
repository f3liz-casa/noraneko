// SPDX-License-Identifier: MPL-2.0
// Firefox の group を(か、その何行かを)、Firefox 自身の <setting-group> で描く。
// about:preferences の initSettingGroup と同じものを渡す: config と getSetting。
// 文言は Fluent(Firefox の訳)。見出しは、絵と、むずかしい題だけをこちらで替える。色と角は nora-ui の値に置き換える(styles.ts の .nf)。

import { h } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";
import type { FirefoxPart } from "../chapters.ts";
import type { FirefoxHost, Head } from "./host.ts";

export function FirefoxGroup({ host, part, head }: { host: FirefoxHost; part: FirefoxPart; head: Head | null }) {
  const ref = useRef<HTMLElement & { config?: unknown; getSetting?: unknown; srdEnabled?: boolean }>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.getSetting = host.getSetting;
    el.srdEnabled = false;
    el.config = host.configOf(part, head);
  }, [host, part]);
  if (!host.has(part.group)) return null;
  return h("setting-group", { ref, groupid: part.group, class: "nf", "data-ff-group": part.group });
}
