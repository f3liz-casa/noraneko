// SPDX-License-Identifier: MPL-2.0
// 字を、探すための形にする。画面にも Gecko にも触らない。
//
//   「文字サイズ」 → [文字|もじ] さ い ず
//
// 漢字の読みは readings.ja.json の表から引く。表は、建てる前に Sudachi が読んだもの
// (tools/scripts/gen-readings.ts)。頁の中では辞書を起こさない(docs/decisions/0020)。
// 言葉の切れ目は BudouX が見つける(nora-ui/words.ts)。

import { wordStarts } from "@nora/shared/nora-ui/words.ts";

/** 漢字を含む言葉 → 読み(ひらがな)。二つ以上あるときは | で並ぶ */
export type Readings = Record<string, string>;

/** 字の一粒。漢字の言葉は一つで、かなと英数字は一字ずつ */
export interface Unit {
  /** 一致させる形。かな漢字のままと、読み */
  forms: string[];
  /** もとの字の中の場所 */
  at: number;
  end: number;
  /** 言葉の始まりか */
  head: boolean;
  /** もとの字がひらがなの一字か(助詞や送りがな) */
  soft?: boolean;
}

export const hasKanji = (s: string) => /\p{Script=Han}/u.test(s);

const SMALL: Record<string, string> = {
  ぁ: "あ", ぃ: "い", ぅ: "う", ぇ: "え", ぉ: "お", っ: "つ", ゃ: "や", ゅ: "ゆ", ょ: "よ", ゎ: "わ", ゕ: "か", ゖ: "け",
};

/**
 * 書きかたの揺れをなくす。全角と半角、大文字と小文字、カタカナとひらがな、
 * ウインドウとウィンドウ、ブラウザとブラウザー、「・」や空きの有無
 */
export const fold = (s: string): string =>
  s.normalize("NFKC").toLowerCase()
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
    .replace(/[ぁぃぅぇぉっゃゅょゎゕゖ]/g, (c) => SMALL[c])
    .replace(/[ー\s・\-‐–—~〜]/g, "");

export function units(text: string, readings: Readings, longest = 10): Unit[] {
  const starts = wordStarts(text);
  const out: Unit[] = [];
  for (let i = 0; i < text.length;) {
    let word = "";
    for (let n = Math.min(longest, text.length - i); n > 0 && !word; n--) {
      const s = text.slice(i, i + n);
      if (Object.hasOwn(readings, s)) word = s;
    }
    if (word) {
      const forms = [fold(word), ...readings[word].split("|").map(fold)];
      out.push({ forms: [...new Set(forms)], at: i, end: i + word.length, head: true });
      i += word.length;
      continue;
    }
    const ch = String.fromCodePoint(text.codePointAt(i)!);
    out.push({ forms: [fold(ch)], at: i, end: i + ch.length, head: starts.has(i), soft: /\p{Script=Hiragana}/u.test(ch) });
    i += ch.length;
  }
  return out;
}
