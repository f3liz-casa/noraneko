// SPDX-License-Identifier: MPL-2.0
// node --test browser-features/settings/test/drops_test.ts
// Drops の頁の、画面にも Gecko にも触らないところ(札の名前と、窓の絵に灯すところ)。
import { test } from "node:test";
import assert from "node:assert/strict";
import { split } from "../src/lib/split.ts";
import { areasOf, boundOf, keyLabel, stamped } from "../src/lib/areas.ts";
import { sampleApi } from "../src/lib/sample.ts";

test("一言の頭を名前にする。括弧の中は、残りへ", () => {
  assert.deepEqual(
    split("タブに自分の名前をつける(ダブルクリック、F2、または右クリック → 名前をつける)。名前はタブについて回る"),
    { head: "タブに自分の名前をつける", rest: "ダブルクリック、F2、または右クリック → 名前をつける。名前はタブについて回る" },
  );
  assert.deepEqual(split("閉じたタブを戻すボタンを、ツールバーに一つ"), { head: "閉じたタブを戻すボタンを、ツールバーに一つ", rest: "" });
  assert.deepEqual(split("見失ったタブを探す二行を、タブの右クリックに。いま見ているタブへ"), { head: "見失ったタブを探す二行を、タブの右クリックに", rest: "いま見ているタブへ" });
  assert.deepEqual(split("Put a name on a tab (double-click or F2). It stays."), { head: "Put a name on a tab", rest: "double-click or F2. It stays." });
});

test("Accel は人の言葉にする", () => {
  assert.equal(keyLabel("Accel+Alt+Z"), "Ctrl+Alt+Z");
  assert.equal(keyLabel("F2"), "F2");
});

test("窓の絵は宣言から灯す(見本の棚の rename-tab と webpanel)", async () => {
  const api = sampleApi("");
  const rt = await api.inspectDrop("ef4fa247-aeec-497c-8166-134af654cde9");
  const a = areasOf(rt);
  assert.equal(a.tabs, true);
  assert.equal(a.menu, true);
  assert.equal(a.looks, true);
  assert.equal(a.side, false);
  assert.deepEqual(a.keys, ["F2"]);
  assert.equal(stamped(rt), true);
  const wp = areasOf(await api.inspectDrop("71e1b258-533d-4424-abdb-7e77c5d5fdd9"));
  assert.equal(wp.side, true);
  assert.equal(wp.settings, true);
});

test("見本の棚: 確認できない一枚は、宣言も印も無い(読むしかない)", async () => {
  const api = sampleApi("");
  const d = await api.inspectDrop("00000000-0000-4000-8000-00000000a11e");
  assert.equal(stamped(d), false);
  assert.equal(d.attestations.every((x) => x.ok), false);
  assert.equal((await sampleApi("mismatch").verifyDrop(d)).ok, false);
});

test("天井の約束は署名が通ったときだけ。印を自分で書いた署名なしの一枚は claimed", async () => {
  const api = sampleApi("");
  const sealed = await api.inspectDrop("ef4fa247-aeec-497c-8166-134af654cde9");
  assert.equal(boundOf(sealed, true), "sealed");
  const claimed = await api.inspectDrop("00000000-0000-4000-8000-0000000c1a1d");
  assert.equal(stamped(claimed), true, "印はある");
  assert.equal(boundOf(claimed, true), "claimed", "でも署名が通らないので、約束しない");
  // sandbox の形(actor.ts の字)だけでも、署名なしなら同じ
  assert.equal(boundOf({ ...claimed, entries: claimed.entries.map((e) => ({ ...e, stamp: null })) }, true), "claimed");
  const open = await api.inspectDrop("00000000-0000-4000-8000-00000000a11e");
  assert.equal(boundOf(open, false), "open");
});
