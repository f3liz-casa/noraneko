// SPDX-License-Identifier: MPL-2.0
// 実演の台本。ただのデータなので、JSON で書いても、ほかの機能から渡してもいい。

/**
 * 指す先。
 *   "#PanelUI-menu-button"                 その selector で、いま見えている最初のもの
 *   { selector: ".tab", text: "旅" }        そのうち、この字を含むもの
 *   { x: 200, y: 40 }                      窓の左上からの px
 */
export type Target = string | { selector: string; text?: string } | { x: number; y: number };

export type Step =
  | { do: "move"; to: Target; ms?: number }
  /** to があれば動いてから押す。button 2 は右クリック */
  | { do: "click"; to?: Target; button?: 0 | 1 | 2; count?: number }
  /** いま焦点のあるところに打つ */
  | { do: "type"; text: string }
  /** "Escape"、"Accel+T" など。Accel は mac では ⌘、ほかでは Ctrl */
  | { do: "key"; key: string }
  | { do: "wait"; ms: number }
  /** 見えるまで待つ(8 秒まで) */
  | { do: "until"; see: Target }
  /** 空の字で消える */
  | { do: "caption"; text: string };

export interface Script {
  steps: Step[];
  /** 実演のためだけの窓を開いて、終わったら閉じる。いまの窓のタブを動かす台本は、これを使う */
  freshWindow?: boolean;
  /** 幕が上がる前に並べておくタブ(freshWindow のときだけ)。from は開いた元で、先に書いたタブの番号。見ているのは最初の一枚 */
  tabs?: StageTab[];
}

export interface StageTab {
  title: string;
  from?: number;
}

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isStr = (v: unknown): v is string => typeof v === "string";

function targetProblem(t: any): string | null {
  if (isStr(t)) return t ? null : "指す先が空";
  if (isStr(t?.selector) && t.selector) return t.text === undefined || isStr(t.text) ? null : "text は字で";
  return isNum(t?.x) && isNum(t?.y) ? null : "指す先は selector か { x, y }";
}

const badMs = (ms: unknown) => !isNum(ms) || ms < 0 || ms > 60_000;

const CHECK: Record<Step["do"], (s: any) => string | null> = {
  move: (s) => targetProblem(s.to) ?? (s.ms !== undefined && badMs(s.ms) ? "ms は 0 から 60000" : null),
  click: (s) =>
    (s.to === undefined ? null : targetProblem(s.to)) ??
    ([undefined, 0, 1, 2].includes(s.button) ? null : "button は 0, 1, 2") ??
    ([undefined, 1, 2, 3].includes(s.count) ? null : "count は 1 から 3"),
  type: (s) => (isStr(s.text) && s.text ? null : "text が無い"),
  key: (s) => (isStr(s.key) && parseKey(s.key) ? null : "key が読めない"),
  wait: (s) => (badMs(s.ms) ? "ms は 0 から 60000" : null),
  until: (s) => targetProblem(s.see),
  caption: (s) => (isStr(s.text) ? null : "text が無い"),
};

function tabProblem(tab: any, i: number): string | null {
  if (!isStr(tab?.title) || !tab.title) return "title が無い";
  return tab.from === undefined || (Number.isInteger(tab.from) && tab.from >= 0 && tab.from < i) ? null : "from は、先に書いたタブの番号";
}

/** 台本のおかしなところを全部。始める前に見るので、途中まで動いて転ぶことが少ない */
export function problems(script: any): string[] {
  if (!Array.isArray(script?.steps) || !script.steps.length) return ["steps が無い"];
  const { steps, tabs = [], freshWindow } = script;
  if (!Array.isArray(tabs)) return ["tabs は並びで"];
  return [
    ...(tabs.length && !freshWindow ? ["tabs は freshWindow のときだけ"] : []),
    ...tabs.flatMap((tab: any, i: number) => {
      const problem = tabProblem(tab, i);
      return problem ? [`tabs の ${i + 1} 番目: ${problem}`] : [];
    }),
    ...steps.flatMap((s: any, i: number) => {
      const problem = Object.hasOwn(CHECK, s?.do) ? CHECK[s.do as Step["do"]](s) : `知らない動き: ${s?.do}`;
      return problem ? [`${i + 1} 番目(${s?.do}): ${problem}`] : [];
    }),
  ];
}

const MODIFIERS = ["Accel", "Shift", "Alt"] as const;
export interface Chord {
  key: string;
  modifiers: (typeof MODIFIERS)[number][];
}

export function parseKey(text: string): Chord | null {
  const parts = text.split("+");
  const key = parts.pop()!;
  if (!key || !parts.every((p) => (MODIFIERS as readonly string[]).includes(p))) return null;
  return { key, modifiers: parts as Chord["modifiers"] };
}
