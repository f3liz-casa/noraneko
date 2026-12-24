// SPDX-License-Identifier: MPL-2.0
// npm run test:chrome
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { dayOf, daysAgo, type DeskTab, errandsOf, joinBySite, nameOf, resting, sheets, tidyable } from "../ops/errands.ts";
import { flatten } from "../../../../shared/nora-ui/i18n/core.ts";

const tab = (key: string, errand: string, more: Partial<DeskTab> = {}): DeskTab => ({
  key, errand, title: key, site: null, lastUsed: 0, pinned: false, selected: false, resting: false, busy: false, ...more,
});

test("つながりのあるタブが一つの用事に。固定したタブは入らない", () => {
  const got = errandsOf([tab("a", "1"), tab("b", "2"), tab("c", "1"), tab("p", "1", { pinned: true })]);
  assert.deepEqual(got.map((e) => [e.id, e.tabs.map((t) => t.key)]), [["1", ["a", "c"]], ["2", ["b"]]]);
});

test("人がまとめたグループが、つながりに勝つ", () => {
  const group = { id: "g", label: "旅" };
  assert.deepEqual(errandsOf([tab("a", "1", { group }), tab("b", "2", { group }), tab("c", "1")]).map((e) => [e.name, e.tabs.length]), [["旅", 2], ["c", 1]]);
});

test("名前は、人の名前 → 検索の言葉 → 最初の題", () => {
  assert.equal(nameOf([tab("題", "1"), tab("b", "1", { words: "ゆず茶" })]), "ゆず茶");
  assert.equal(nameOf([tab("題", "1"), tab("b", "1")]), "題");
  assert.equal(nameOf([tab("題", "1", { group: { id: "g", label: "" }, words: "ゆず" })]), "ゆず");
});

test("片づけても、見ている用事と音の鳴る用事は残る", () => {
  const all = errandsOf([tab("a", "1", { selected: true }), tab("b", "1"), tab("c", "2", { busy: true }), tab("d", "3"), tab("e", "4", { resting: true })]);
  assert.deepEqual(tidyable(all).map((e) => e.id), ["3"]);
  assert.deepEqual(resting(all).map((e) => e.id), ["4"]);
});

test("半分だけしまわれた用事も「続き」に出る(見えないタブを作らない)", () => {
  const all = errandsOf([tab("a", "1"), tab("b", "1", { resting: true })]);
  assert.deepEqual([resting(all).length, tidyable(all).length], [1, 1]);
});

test("紙に載るのは、となり合う同じ用事の二枚以上。グループには敷かない", () => {
  const group = { id: "g", label: "" };
  const got = sheets([tab("a", "1"), tab("b", "2"), tab("c", "2"), tab("r", "9", { resting: true }), tab("d", "2"), tab("e", "1"), tab("f", "3", { group }), tab("g", "3", { group })]);
  assert.deepEqual([...got], [["b", "first"], ["c", "middle"], ["d", "last"]]);
});

test("ひとりのタブは、机にある同じサイトの用事へ。しまってある用事は起こさない", () => {
  const me = tab("new", "9", { site: "a.example" });
  assert.equal(joinBySite(me, [me, tab("x", "1", { site: "a.example", lastUsed: 1 }), tab("y", "2", { site: "a.example", lastUsed: 5 })]), "2");
  assert.equal(joinBySite(me, [me, tab("x", "1", { site: "a.example", resting: true })]), null);
  assert.equal(joinBySite(me, [me, tab("friend", "9"), tab("x", "1", { site: "a.example" })]), null);
  assert.equal(joinBySite({ ...me, site: null }, [me, tab("x", "1")]), null);
});

test("夜ふかしは前の日のうち", () => {
  const at = (d: number, h: number) => new Date(2026, 11, d, h).getTime();
  assert.equal(dayOf(at(24, 2)), dayOf(at(23, 22)));
  assert.notEqual(dayOf(at(24, 5)), dayOf(at(23, 22)));
  assert.deepEqual([daysAgo(at(23, 22), at(24, 2)), daysAgo(at(23, 22), at(24, 9)), daysAgo(at(20, 9), at(24, 9))], [0, 1, 4]);
});

test("desk の言葉が en-US と ja-JP で揃っている", () => {
  const read = (l: string) => Object.keys(flatten(JSON.parse(readFileSync(join(import.meta.dirname, `../../../../../i18n/${l}/browser-chrome.json`), "utf8")).desk)).sort();
  assert.deepEqual(read("ja-JP"), read("en-US"));
});
