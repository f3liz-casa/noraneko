// SPDX-License-Identifier: MPL-2.0
// 言葉の切れ目。BudouX(Google の小さな道具。辞書を持たず、字の並びだけで見つける)に聞く。
//
//   phrases("キーボード移動とスクロール")  → キーボード移動と / スクロール    折り返していい所
//   wordStarts("文字を大きく")            → 0, 2, 3                        言葉の始まり
//
// 日本語のための道具なので、かなも漢字も無い字は、そのまま一つで返る。

import { jaModel, jaWordModel, Parser } from "budoux";

const JAPANESE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

const once = (model: ConstructorParameters<typeof Parser>[0]) => {
  let parser: Parser | undefined;
  return () => (parser ??= new Parser(model));
};
const phraseParser = once(jaModel);
const wordParser = once(jaWordModel);

/** 折り返していい所で分けた字 */
export const phrases = (text: string): string[] => (JAPANESE.test(text) ? phraseParser().parse(text) : [text]);

/** 言葉の始まり(字の中の場所。頭の 0 も入る)。字の種類が変わる所も数える */
export function wordStarts(text: string): Set<number> {
  const at = new Set([0]);
  if (JAPANESE.test(text)) for (const n of wordParser().parseBoundaries(text)) at.add(n);
  for (const m of text.matchAll(/(?<![\p{L}\p{N}])[\p{L}\p{N}]|(?<![\p{Script=Katakana}ー])\p{Script=Katakana}|(?<!\p{Script=Han})\p{Script=Han}/gu)) at.add(m.index);
  return at;
}
