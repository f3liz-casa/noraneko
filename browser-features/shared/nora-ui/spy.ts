// SPDX-License-Identifier: MPL-2.0
// いま画面に見えているまとまり。縦に長い一枚で、レールのどの行を塗るかを決める。

import { useEffect, useState } from "preact/hooks";

/** これより少ししか見えていないものは、まだ「見えている」に入れない(余白や、ふちだけのとき) */
const ENOUGH = 28;

export function useInView(ids: string[]): string[] {
  const key = ids.join(" ");
  const [seen, setSeen] = useState(""); // 並びが同じなら描き直さないように、字で持つ
  useEffect(() => {
    let raf = 0;
    const look = () => {
      raf = 0;
      setSeen(ids.filter((id) => {
        const box = document.getElementById(id)?.getBoundingClientRect();
        if (!box?.height) return false; // 隠れているか、まだ無い
        const shown = Math.min(box.bottom, window.innerHeight) - Math.max(box.top, 0);
        return shown >= Math.min(ENOUGH, box.height);
      }).join(" "));
    };
    const later = () => { raf ||= requestAnimationFrame(look); };
    look();
    window.addEventListener("scroll", later, { passive: true });
    window.addEventListener("resize", later);
    // 中身が後から入る(Firefox の設定など)ので、高さが変わったら見直す
    const ro = new ResizeObserver(later);
    ro.observe(document.body);
    return () => {
      window.removeEventListener("scroll", later);
      window.removeEventListener("resize", later);
      ro.disconnect();
      if (raf) cancelAnimationFrame(raf);
    };
  }, [key]);
  return seen ? seen.split(" ") : [];
}
