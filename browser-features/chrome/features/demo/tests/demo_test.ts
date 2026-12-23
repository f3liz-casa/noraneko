// SPDX-License-Identifier: MPL-2.0
// npm run test:chrome
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { along, ease, travelMs, typingMs } from "../ops/motion.ts";
import { parseKey, problems } from "../ops/script.ts";
import { flatten } from "../../../../shared/nora-ui/i18n/core.ts";

const [a, b] = [{ x: 10, y: 10 }, { x: 510, y: 300 }];

test("道筋は、出たところから、着くところまで", () => {
  assert.deepEqual([along(a, b, 0), along(a, b, 1)], [a, b]);
  assert.deepEqual(along(a, a, 0.5), a);
  const line = (p: { x: number; y: number }) => Math.abs((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / Math.hypot(b.x - a.x, b.y - a.y);
  for (let t = 0; t <= 1; t += 0.05) assert.ok(line(along(a, b, t)) <= 40.01);
  assert.ok(line(along(a, b, 0.5)) > 10, "すこし弓なり");
});

test("出だしと終わりはゆっくりで、戻らない", () => {
  const v = Array.from({ length: 21 }, (_, i) => ease(i / 20));
  assert.ok(v.every((x, i) => !i || x >= v[i - 1]));
  assert.ok(v[1] < 0.01 && 1 - v[19] < 0.01);
  assert.deepEqual([ease(-1), ease(2)], [0, 1]);
});

test("遠いほど長く、でも 1.1 秒まで", () => {
  assert.equal(travelMs(a, a), 0);
  assert.ok(travelMs(a, { x: 60, y: 10 }) < travelMs(a, b));
  assert.equal(travelMs(a, { x: 99999, y: 0 }), 1100);
  assert.equal(typingMs("a", 3), typingMs("a", 3));
});

test("台本のおかしなところは、始める前に全部言う", () => {
  assert.deepEqual(problems({ steps: [{ do: "click", to: "#x" }, { do: "key", key: "Accel+Shift+T" }, { do: "caption", text: "" }, { do: "move", to: { x: 0, y: 0 } }] }), []);
  assert.equal(problems({ steps: [{ do: "fly" }, { do: "constructor" }, { do: "move" }, { do: "wait", ms: -1 }, { do: "key", key: "Hyper+T" }, { do: "click", button: 9 }, null] }).length, 7);
  assert.equal(problems(null).length, 1);
  assert.equal(problems({ steps: [] }).length, 1);
  const steps = [{ do: "wait", ms: 0 }];
  assert.deepEqual(problems({ freshWindow: true, tabs: [{ title: "旅" }, { title: "宿", from: 0 }], steps }), []);
  assert.equal(problems({ tabs: [{ title: "旅" }], steps }).length, 1);
  assert.equal(problems({ freshWindow: true, tabs: [{ title: "" }, { title: "宿", from: 1 }, null], steps }).length, 3);
});

test("打鍵の読みかた", () => {
  assert.deepEqual(parseKey("Accel+Shift+T"), { key: "T", modifiers: ["Accel", "Shift"] });
  assert.deepEqual(parseKey("Escape"), { key: "Escape", modifiers: [] });
  assert.equal(parseKey("Accel+"), null);
});

test("demo の言葉が en-US と ja-JP で揃っている", () => {
  const read = (l: string) => Object.keys(flatten(JSON.parse(readFileSync(join(import.meta.dirname, `../../../../../i18n/${l}/browser-chrome.json`), "utf8")).demo)).sort();
  assert.deepEqual(read("ja-JP"), read("en-US"));
});
