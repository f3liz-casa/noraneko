// SPDX-License-Identifier: MPL-2.0
// 棚の札に、何と書くか。
//
// 言葉の確かめ(2026-12-24)で、六人とも「rename-tab」「webpanel」という札では何のことか分からず、
// 開発者の棚に見えた。一方で registry の一言(note)は、もう「何をするか」をふつうの言葉で書いている。
// だから **一言の頭を名前にする**: 最初の括弧か句点までを大きく、残りを小さく。札(name)は、
// drop の正体として小さく添える。
//
// 一言は、いまは日本語だけ(registry の drop.toml の note)。言葉ごとの一言(index.json の notes)が
// あればそちらを使い、無いのに日本語以外の画面なら「説明は日本語だけ」と添える ── 黙って混ぜない。

import { chain, lang } from "@nora/shared/nora-ui/i18n/mod.ts";
import { split } from "./split.ts";

export { split };

/** registry の一言が書かれている言葉(notes が無いとき) */
const NOTE_LANG = "ja";

export interface Words {
  /** 名前として大きく出すところ */
  head: string;
  /** 残り(括弧の中身など)。無ければ "" */
  rest: string;
  /** 画面の言葉と違う言葉で書かれていれば、その言葉。同じなら null */
  other: string | null;
}

/** 画面の言葉の順に notes を探す(ja-JP-x-kansai → ja-JP → ja …)。無ければ note */
export function pickNote(note: string, notes?: Record<string, string>): { text: string; lang: string } {
  const have = notes ?? {};
  for (const l of chain) {
    for (const k of [l, l.split("-")[0]]) {
      if (have[k]) return { text: have[k], lang: k };
    }
  }
  return { text: note, lang: NOTE_LANG };
}

export function wordsOf(item: { name: string; note?: string; notes?: Record<string, string> }): Words {
  const picked = pickNote(item.note ?? "", item.notes);
  if (!picked.text) return { head: item.name, rest: "", other: null };
  const { head, rest } = split(picked.text);
  const same = lang.split("-")[0] === picked.lang.split("-")[0];
  return { head, rest, other: same ? null : picked.lang };
}
