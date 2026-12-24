// SPDX-License-Identifier: MPL-2.0
// 一言を、名前(頭)と残りに分ける(lib/words.ts から使う)。言葉の表に触らないので、node の試験で動く。

/** 最初の「(」「(」か、文の終わりで切る。切れなければ全部が名前 */
export function split(text: string): { head: string; rest: string } {
  const s = text.trim();
  const m = /^(.{4,}?)(?:\s*[((]|。|\.\s)/u.exec(s);
  if (!m) return { head: s.replace(/[。.]$/u, ""), rest: "" };
  const head = m[1].replace(/[、,]\s*$/u, "");
  let rest = s.slice(m[0].length).trim();
  // 括弧で始めた残りは、閉じ括弧を外す(「ダブルクリック、F2)。名前は…」→「ダブルクリック、F2。名前は…」)
  if (/[((]$/u.test(m[0])) rest = rest.replace(/^(.*?)[))]\s*。?\s*(.*)$/su, (_, a: string, b: string) => {
    const tail = b.replace(/^[.。]\s*/u, "");
    return tail ? `${a}${/[\u3040-\u30ff\u4e00-\u9fff]/u.test(a) ? "。" : ". "}${tail}` : a;
  });
  return { head, rest: rest.replace(/^[、,]\s*/u, "") };
}
