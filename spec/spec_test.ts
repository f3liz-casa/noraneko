// SPDX-License-Identifier: MPL-2.0
// spec/drops.json の examples を、生成された TS(modules/drops/spec.sys.mts)が満たすか。
// Ruby の側は tools/test/drops_spec_test.rb が同じ examples を読む。
import { test } from "node:test";
import spec from "./drops.json" with { type: "json" };
import * as S from "../browser-features/modules/modules/drops/spec.sys.mts";
import * as K from "../kit/webext-actors/_shared/spec.gen.ts";

const RE: Record<string, RegExp> = {
  registry: S.REGISTRY_NAME_RE,
  drop: S.DROP_NAME_RE,
  uuid: S.UUID_RE,
  semver: S.SEMVER_RE,
};

function assert(cond: boolean, msg: string): void {
  if (!cond) throw new Error(msg);
}

test("names", () => {
  for (const [key, ex] of Object.entries(spec.examples.names)) {
    for (const s of ex.ok) assert(RE[key].test(s), `${key}: ${s} は通るはず`);
    for (const s of ex.ng) assert(!RE[key].test(s), `${key}: ${s} は通らないはず`);
  }
});

test("aliases", () => {
  for (const a of spec.examples.alias) {
    for (const m of [S, K]) {
      const got = a.kind === "drop" ? m.dropAlias(a.uuid, a.version) : m.depAlias(a.uuid, a.version);
      assert(got === a.is, `${a.kind}: ${got} != ${a.is}`);
    }
  }
});
