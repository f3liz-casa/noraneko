// SPDX-License-Identifier: MPL-2.0
// いま読んでいる場所。縦に長い一枚で、レールのどの行がいまの場所かを決める。
// 頭から offset px のところを過ぎた最後のまとまりが「いま」。末尾まで巻いたら最後のもの。

import { useEffect, useState } from "preact/hooks";

export function useScrollSpy(ids: string[], offset = 96): string | undefined {
  const [now, setNow] = useState<string | undefined>(ids[0]);
  const key = ids.join(" ");
  useEffect(() => {
    if (!ids.length) return setNow(undefined);
    let raf = 0;
    const pick = () => {
      raf = 0;
      const els = ids
        .map((id) => document.getElementById(id))
        .filter((e): e is HTMLElement => !!e && e.offsetParent !== null);
      if (!els.length) return setNow(undefined);
      const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      let cur = els[0];
      for (const el of els) if (el.getBoundingClientRect().top <= offset) cur = el;
      setNow(atEnd && window.scrollY > 0 ? els[els.length - 1].id : cur.id);
    };
    const onScroll = () => { raf ||= requestAnimationFrame(pick); };
    pick();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    // 中身が後から入る(Firefox の設定など)ので、高さが変わったら選び直す
    const ro = new ResizeObserver(onScroll);
    ro.observe(document.body);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      ro.disconnect();
      if (raf) cancelAnimationFrame(raf);
    };
  }, [key, offset]);
  return now;
}
