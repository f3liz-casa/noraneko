// SPDX-License-Identifier: MPL-2.0
// 棚: drop を面に並べる。一件が一枚の札で、押すとその drop のパネルへ。
//
// 前は一列の行だった。数が増えると、上から下へ読むしかない ── 名前も一言も
// 端に押しやられて、絵の意味も無くなる。GNOME Software と同じ形にした:
// 面に並べて、選んだ一つは**別のパネル**で開く。
//
// 並ぶ字(名前・一言)は registry から来たもの。**必ずテキストとして描く**。

import type { CatalogItem, InstalledDrop } from "../lib/privileged.ts";
import { Mark, Tile } from "@nora/shared/nora-ui/parts.tsx";
import { t } from "@nora/shared/nora-ui/i18n/mod.ts";

// 絵が無い drop の頭文字は nora-ui の Tile(六色から名前で決める。サイト noraneko.f3liz.casa と同じ六色)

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
    <div class="shelf">
      {items.map((i) => {
        const have = installed[i.uuid];
        const update = have && newer(i.version, have?.versions?.[0]);
        return (
          <button
            class="tile-card"
            key={`${i.registry}:${i.uuid}`}
            onClick={() => onOpen(i)}
            title={i.uuid}
          >
            <Tile name={i.name} icon={i.icon} />
            <span class="name">{i.name}</span>
            <span class="desc">{i.note}</span>
            <span class="foot">
              {have
                ? (update ? <Mark kind="caution">{t("drops.mark.update")}</Mark> : <Mark kind="ok">{t("drops.mark.installed")}</Mark>)
                : (i.rekor === null ? <Mark kind="caution">{t("drops.mark.unsigned")}</Mark> : <span class="nu-desc">{t("drops.mark.signed")}</span>)}
              <code class="nu-key">{i.version ?? "?"} · {i.uuid}</code>
            </span>
          </button>
        );
      })}
    </div>
  );
}
