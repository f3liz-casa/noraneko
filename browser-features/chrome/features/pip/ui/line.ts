// SPDX-License-Identifier: MPL-2.0

/**
 * 止めて手を離したときに残る、下のふちの細い線。長さが、止めた所。そこで、ねこが寝ている。
 * 見せる・隠すは pip.css が、Firefox の付ける印(playing・showing)だけを見て決める。ここは置いて、長さを写すだけ。
 */

// 絵は、新しいタブのねこ(pages-newtab の NewTab.tsx)と同じ形。小窓の CSP は data: の絵を通さないので、要素で置く
const SVG = "http://www.w3.org/2000/svg";
const CAT: [string, Record<string, string>][] = [
  ["path", { class: "nora-cat-tail", d: "M9 23C3 25 3 33 9 34" }],
  ["path", { class: "nora-cat-body", d: "M5 26C5 14 14 8 26 8s21 7 22 18z" }],
  ["path", { class: "nora-cat-body", d: "M34.5 19C34.5 13 35 7 36.6 3.4 37 2.6 37.8 2.6 38.4 3.2L43 7.6Q46 7 49 7.6L53.6 3.2C54.2 2.6 55 2.6 55.4 3.4 57 7 57.5 13 57.5 19 57.5 23.5 53 26 46 26S34.5 23.5 34.5 19Z" }],
  ["path", { class: "nora-cat-eyes", d: "M39.6 17.4q2.1 2 4.2 0M48.2 17.4q2.1 2 4.2 0" }],
];

function cat(doc: any): any {
  const svg = doc.createElementNS(SVG, "svg");
  svg.setAttribute("class", "nora-cat");
  svg.setAttribute("viewBox", "0 0 64 36");
  for (const [name, attrs] of CAT) {
    const part = doc.createElementNS(SVG, name);
    for (const [k, v] of Object.entries(attrs)) part.setAttribute(k, v);
    svg.append(part);
  }
  return svg;
}

export function restingLine(player: any, withCat: boolean): void {
  const doc = player.document;
  const line = doc.createElement("div");
  line.id = "nora-line";
  line.setAttribute("aria-hidden", "true");
  if (withCat) line.append(cat(doc));
  doc.getElementById("controls").append(line);

  // Firefox は、動画の今の所を、この関数で小窓に渡してくる(PictureInPicture.sys.mjs)。渡されたものを、線にも写す。
  // 生放送のように長さの無いものは undefined で来る。そのときは線は引かず、ねこだけ
  const pass = player.setScrubberPosition;
  player.setScrubberPosition = (at: number | undefined) => {
    pass(at);
    line.classList.toggle("endless", at === undefined);
    line.style.setProperty("--at", String(at ?? 0));
  };
}

/**
 * 字幕の逃げる高さ。ボタンを出しているあいだ、Firefox は字幕を上へよける。線の分も足すかは、線が画面に居るか
 * (offsetParent)で決めているが、下の一段はもう線ごと低くした。足すと、字幕がまんなかのボタンに届いてしまう。
 */
export function keepSubtitlesLow(player: any): void {
  Object.defineProperty(player.document.getElementById("scrubber"), "offsetParent", { value: null, configurable: true });
}
