// SPDX-License-Identifier: MPL-2.0
// 言葉で探す。画面にも Gecko にも触らない。
//
//   「文字を大きくしたい」 → 文字・大き(く) の二つで引き、両方に合うものを先に
//   「もじ」              → 読みで「文字」に合う
//
// 問いをどこで切るかは、探される側の言葉で決める。語の始まり(BudouX)から、合うかぎり長く取る。
// だから、辞書を頁に持ち込まなくても「毎回保存先を聞く」を 保存先・聞く に分けられる。
// 珍しい言葉ほど重く見る(「使用する」のような、どこにでもある言葉は軽い)。

import { wordStarts } from "@nora/shared/nora-ui/words.ts";
import { fold, hasKanji, type Readings, type Unit, units } from "./reading.ts";

export interface Doc {
  id: string;
  /** 見出し。合った所を見せるのはここだけ */
  title: string;
  /** 重さと字。言いかえ・説明・選べるもの・置いてある場所 */
  more: [weight: number, text: string][];
}

export interface Hit<D extends Doc> {
  doc: D;
  score: number;
  /** title の中で合った所(もとの字の中の場所) */
  marks: [number, number][];
}

export const TITLE = 10;
const HIRAGANA = /^\p{Script=Hiragana}$/u;

/** それだけでは手がかりにならない言葉(助詞と助動詞など。fold した形で)。問いの頭にあるときは落とさない */
const QUIET = new Set(
  ("を が に は の と で も へ や か から まで より って など だけ です ます ました たい する した して し せる させ させる れる られる られ れ ない なく なし た て だ な さ " +
    "いる ある なる なつ なり よう こと もの とき ください ほしい どこ どうやつて ん い く う き " +
    "the a an to of in on for my is it do how i want with and or").split(" ").map(fold),
);

/** 手がかりになる長さか(漢字なら一字から、ほかは二字から) */
const enough = (folded: string) => folded.length >= 2 || hasKanji(folded);

/**
 * 打っている途中の字を落とした問い。「もじ」を打つと、途中で「もj」になる。
 * まだ手がかりにならないうちは空(画面は、そのまま待つ)
 */
export function settled(typed: string): string {
  const q = typed.trim().replace(/(?<=[\p{Script=Hiragana}ー])[a-zａ-ｚ]{1,2}$/iu, "");
  return enough(fold(q)) ? q : "";
}

/** 合いかたの注文 */
interface Ask {
  /** 送りがなの手前で切った言葉か。暗|く は「暗い」に合わせて、「暗号」には合わせない */
  inflects?: boolean;
  /** 助詞で終わる言葉か。どう|が は「動画」には合わせて、「タブを」のような字の並びには合わせない */
  loose?: boolean;
}

interface Found { score: number; at: number; end: number }

/** piece が、字のどこかから合うか。いちばん良い合いかたを返す */
function findIn(piece: string, us: Unit[], ask: Ask): Found | null {
  const last = us.at(-1);
  if (!last) return null;
  // 言葉の頭でなくても合う(「ダークモード」の「モード」)。ただし一字だけのときと、ひらがなの途中からは合わせない
  const middle = [...piece].length >= 2;
  const next = (i: number) => us[i + 1]?.forms[0] ?? "";
  const walk = (i: number, rest: string): { end: number; whole: boolean } | null => {
    const u = us[i];
    if (!u) return null;
    for (const f of u.forms) {
      if (f === rest) {
        if (ask.loose && u.end - u.at === 1) continue;
        if (ask.inflects && !HIRAGANA.test(next(i))) continue;
        return { end: u.end, whole: us[i + 1]?.head ?? true };
      }
      if (rest.startsWith(f)) {
        const r = walk(i + 1, rest.slice(f.length));
        if (r) return r;
      } else if (f.startsWith(rest) && !(ask.inflects && !HIRAGANA.test(f[rest.length]))) return { end: u.end, whole: false };
    }
    return null;
  };
  let best: Found | null = null;
  us.forEach((u, i) => {
    if ((!u.head && (!middle || u.soft)) || u.forms[0] === "") return;
    const r = walk(i, piece);
    if (!r) return;
    // 短い見出しに合うほど、それのことを言っている
    const cover = (r.end - u.at) / (last.end - us[0].at);
    const score = (u.head ? 1 : 0.5) + (r.whole ? 0.4 : 0) + 0.6 * cover;
    if (!best || score > best.score) best = { score, at: u.at, end: r.end };
  });
  return best;
}

export interface Index<D extends Doc> {
  readings: Readings;
  docs: { doc: D; fields: { weight: number; units: Unit[] }[] }[];
}

export function indexOf<D extends Doc>(docs: D[], readings: Readings): Index<D> {
  return {
    readings,
    docs: docs.map((doc) => ({
      doc,
      fields: [[TITLE, doc.title] as [number, string], ...doc.more].filter(([, s]) => s).map(([weight, s]) => ({ weight, units: units(s, readings) })),
    })),
  };
}

/** doc の番号 → 重さと、title の中の場所 */
type Rows = Map<number, { score: number; mark?: [number, number] }>;

function lookup(index: Index<Doc>, piece: string, ask: Ask = {}): Rows {
  const rows: Rows = new Map();
  index.docs.forEach(({ fields }, n) => {
    fields.forEach(({ weight, units: us }, i) => {
      const f = findIn(piece, us, ask);
      if (!f) return;
      const old = rows.get(n);
      rows.set(n, { score: Math.max(old?.score ?? 0, f.score * weight), mark: i === 0 ? [f.at, f.end] : old?.mark });
    });
  });
  return rows;
}

export interface Piece {
  text: string;
  rows: Rows;
  /** 語尾を落として合わせたものは、少し軽く */
  sure: number;
}

/** 問いを、探される側にある言葉で切る */
export function piecesIn(index: Index<Doc>, query: string): Piece[] {
  const out: Piece[] = [];
  for (const chunk of query.normalize("NFKC").split(/[\s、。,.!?「」()/・:…]+/).filter(Boolean)) {
    // 語の始まりは、BudouX と、読みの表にある言葉から(毎回|保存|先)
    const known = units(chunk, index.readings).filter((u) => u.end - u.at > 1).flatMap((u) => [u.at, u.end]);
    const starts = [...new Set([...wordStarts(chunk), ...known])].filter((at) => at < chunk.length).sort((a, b) => a - b);
    const wordAt = (at: number) => chunk.slice(at, starts.find((s) => s > at) ?? chunk.length);
    /** end で終わる最後の語が、助詞などか(問いの頭の語は除く) */
    const endsQuiet = (from: number, end: number) => {
      const at = starts.findLast((s) => s < end) ?? 0;
      return at > from && QUIET.has(fold(chunk.slice(at, end)));
    };
    let at = 0;
    while (at < chunk.length) {
      const word = wordAt(at);
      if (at > 0 && QUIET.has(fold(word))) { at += word.length; continue; }
      let end = chunk.length;
      for (; end > at; end--) {
        const text = fold(chunk.slice(at, end));
        if (!enough(text)) { end = at; break; }
        const cut = end < chunk.length && !starts.includes(end);
        // 語の途中で切っていいのは、送りがなの所だけ(アド|オン、以|外 には切らない)
        if (cut && !HIRAGANA.test(chunk[end])) continue;
        const loose = endsQuiet(at, end);
        const inflects = end < chunk.length && HIRAGANA.test(chunk[end]) && hasKanji(chunk[end - 1]) && (cut || !QUIET.has(fold(wordAt(end))));
        let rows = lookup(index, text, { loose, inflects });
        if (!rows.size && inflects) rows = lookup(index, text, { loose });
        if (!rows.size) continue;
        if (!out.some((p) => p.text === text)) out.push({ text, rows, sure: cut ? 0.7 : 1 });
        break;
      }
      // 取った所の、次の語の始まりから。語尾(くろ|く)は飛ばす
      at = starts.find((s) => s >= Math.max(end, at + 1)) ?? chunk.length;
    }
  }
  return out;
}

export function search<D extends Doc>(index: Index<D>, query: string, most = 12): Hit<D>[] {
  const pieces = piecesIn(index, query);
  if (!pieces.length) return [];
  const all = pieces.reduce((n, p) => n + p.sure, 0);
  const sum = new Map<number, { score: number; met: number; marks: [number, number][] }>();
  for (const { rows, sure } of pieces) {
    const rare = Math.log(1 + index.docs.length / rows.size) * sure;
    for (const [n, { score, mark }] of rows) {
      const s = sum.get(n) ?? { score: 0, met: 0, marks: [] };
      s.score += score * rare;
      s.met += sure;
      if (mark) s.marks.push(mark);
      sum.set(n, s);
    }
  }
  const hits = [...sum]
    .map(([n, s]) => ({ doc: index.docs[n].doc, score: s.score * (s.met / all), marks: s.marks.sort((a, b) => a[0] - b[0]) }))
    .sort((a, b) => b.score - a.score);
  // 一番のものから遠く離れたものは、合っていないのと同じ
  return hits.filter((h) => h.score >= hits[0].score * 0.3).slice(0, most);
}
