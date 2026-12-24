// SPDX-License-Identifier: MPL-2.0
// 棚: 足せるものを面に並べる。一件が一枚の札で、押すとその一枚の頁へ。
//
// 札の名前は、registry の一言の頭(lib/words.ts)。「rename-tab」のような札(name)は、正体として小さく。
// 言葉の確かめで、六人とも札の名前では何のことか分からず、「判あり」は「訳あり品」に読まれた。
// 印は「確認ずみ」「確認できない」と言う。意味は前と同じ(registry の署名がある / 無いか合わない)。
//
// 並ぶ字(名前・一言)は registry から来たもの。**必ずテキストとして描く**。

import type { CatalogItem, InstalledDrop } from "../lib/privileged.ts";
import { wordsOf } from "../lib/words.ts";
import { Mark, Tile } from "@nora/shared/nora-ui/parts.tsx";
import { t } from "@nora/shared/nora-ui/i18n/mod.ts";

/** 1.3.0 と 1.10.0 を数で比べる(字で比べると 10 < 3 になる) */
export function newer(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  const xs = a.split(".").map(Number), ys = b.split(".").map(Number);
  for (let i = 0; i < Math.max(xs.length, ys.length); i++) {
    const x = xs[i] ?? 0, y = ys[i] ?? 0;
    if (Number.isNaN(x) || Number.isNaN(y)) return false;
    if (x !== y) return x > y;
  }
  return false;
}

export function Shelf({ items, installed, onOpen }: {
  items: CatalogItem[];
  installed: Record<string, InstalledDrop>;
  onOpen: (i: CatalogItem) => void;
}) {
  return (
    <ul class="shelf">
      {items.map((i) => {
        const have = installed[i.uuid];
        const update = have && newer(i.version, have?.versions?.[0]);
        const w = wordsOf(i);
        return (
          <li key={`${i.registry}:${i.uuid}`}>
            <button class={`tile-card ${have ? "have" : ""}`} onClick={() => onOpen(i)} title={i.name}>
              <Tile name={i.name} icon={i.icon} />
              <span class="name">{w.head}</span>
              {w.rest && <span class="desc">{w.rest}</span>}
              <span class="foot">
                {have
                  ? (update ? <Mark kind="caution">{t("drops.mark.update")}</Mark> : <Mark kind="ok">{t("drops.mark.installed")}</Mark>)
                  : (i.rekor === null ? <Mark kind="caution">{t("drops.mark.unchecked")}</Mark> : <span class="checked">{t("drops.mark.checked")}</span>)}
                <span class="slug">{i.name}</span>
                {w.other && <span class="slug">{t("drops.word.other")}</span>}
                <code class="nu-key">{i.version ?? "?"} · {i.uuid}</code>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
