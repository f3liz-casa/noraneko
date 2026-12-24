// SPDX-License-Identifier: MPL-2.0
// いま画面に見えているまとまり。縦に長い一枚で、レールのどの行を塗るかを決める。

import { useEffect, useState } from "preact/hooks";

/** これより少ししか見えていないものは、まだ「見えている」に入れない(余白や、ふちだけのとき) */
const ENOUGH = 28;

/** there は中身のあるもの(隠れていても、まだ描けていなくても入らない)、seen はそのうち画面に見えているもの */
export function useInView(ids: string[]): { there: string[]; seen: string[] } {
  const key = ids.join(" ");
  // 並びが同じなら描き直さないように、字で持つ
  const [there, setThere] = useState("");
  const [seen, setSeen] = useState("");
  useEffect(() => {
    let raf = 0;
    const look = () => {
      raf = 0;
      const boxes = ids.map((id) => [id, document.getElementById(id)?.getBoundingClientRect()] as const).filter(([, box]) => box?.height);
      setThere(boxes.map(([id]) => id).join(" "));
      setSeen(boxes.filter(([, box]) => {
        const shown = Math.min(box!.bottom, window.innerHeight) - Math.max(box!.top, 0);
        return shown >= Math.min(ENOUGH, box!.height);
      }).map(([id]) => id).join(" "));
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
  const list = (s: string) => (s ? s.split(" ") : []);
  return { there: list(there), seen: list(seen) };
}
