// SPDX-License-Identifier: MPL-2.0
/**
 * registry(配布元)と、そこに置かれた drop の在りか。
 *
 * 正体は uuid、名前は札(Julia の General と同じ絵。別の registry に同じ名前があっても
 * uuid が違えば別のもの)。ここは「どこから来るか」だけを扱い、落とす・入れるは知らない。
 */

const PREF_REGISTRIES = "noraneko.drops.registries"; // JSON: Registry[]。空なら既定の一つ

export const DEFAULT_REGISTRY: Registry = {
  name: "f3liz",
  base: "https://dl.f3liz.casa/drop",
  identity: "https://github.com/f3liz-casa/noraneko-registry/.github/workflows/verify-and-sign.yml@refs/heads/main",
  issuer: "https://token.actions.githubusercontent.com",
};
export function listRegistries(): Registry[] {
  try {
    const v = JSON.parse(Services.prefs.getStringPref(PREF_REGISTRIES, "[]")) as Registry[];
    return v.length ? v : [DEFAULT_REGISTRY];
  } catch {
    return [DEFAULT_REGISTRY];
  }
}
export function addRegistry(r: Registry): void {
  if (!REGISTRY_NAME_RE.test(r.name)) throw new Error(`bad registry name: ${r.name}`);
  if (!/^https:\/\/[^\s/]+(\/[^\s]*)?$/.test(r.base)) throw new Error(`base は https の URL で: ${r.base}`);
  if (!/^https:\/\//.test(r.identity)) throw new Error(`identity は workflow の URL で: ${r.identity}`);
  const all = listRegistries().filter((x) => x.name !== r.name);
  all.push({ ...r, base: r.base.replace(/\/$/, ""), issuer: r.issuer || DEFAULT_REGISTRY.issuer });
  Services.prefs.setStringPref(PREF_REGISTRIES, JSON.stringify(all));
}
export function removeRegistry(name: string): void {
  const all = listRegistries().filter((x) => x.name !== name);
  Services.prefs.setStringPref(PREF_REGISTRIES, JSON.stringify(all));
}
function registryByName(name?: string): Registry {
  const all = listRegistries();
  const r = name ? all.find((x) => x.name === name) : all[0];
  if (!r) throw new Error(`registry "${name}" が無い(設定で足せる)`);
  return r;
}

// 名前・uuid・版の形は Drops の約束(spec/drops.json)。ここで書かず、生成された spec.sys.mjs から読む
import { DROP_NAME_RE, REGISTRY_NAME_RE, SEMVER_RE, UUID_RE } from "./spec.sys.mjs";
import type { DepRef, DropEntry, DropManifest, Registry, Shot } from "../../../../spec/types.ts";
// 約束の型は spec/types.ts に一つだけ置く(Drops 設計案の段階 3)。ここからも今までどおり読める
export type { Registry, DropEntry, Shot, DropManifest, DepRef };
export { DROP_NAME_RE, REGISTRY_NAME_RE, SEMVER_RE, UUID_RE };

/**
 * drop の正体は uuid(registry の drop.toml で一度振ったら変えない)。配る URL も、ここに入れる字も uuid。
 */
export function parseUuid(ref: string): string {
  const u = ref.trim().toLowerCase();
  if (!UUID_RE.test(u)) throw new Error(`書きかたは uuid(例: ec4dfa7c-9e5a-4c1d-8d0d-771e3ee81030): ${ref}`);
  return u;
}

/** dl の path: <uuid>(最新)か <uuid>/v/<semver>(その版のまま) */
export function dropPath(uuid: string, semver?: string): string {
  if (semver && !SEMVER_RE.test(semver)) throw new Error(`bad version: ${semver}`);
  return semver ? `${uuid}/v/${semver}` : uuid;
}

/** manifest.json は bytes のまま持つ(判はその bytes に対して押されている) */
export async function fetchDropManifest(reg: Registry, uuid: string, semver?: string): Promise<{ manifest: DropManifest; bytes: Uint8Array }> {
  const resp = await fetch(`${reg.base}/${dropPath(uuid, semver)}/manifest.json`, { cache: "no-store" });
  if (!resp.ok) throw new Error(`no drop ${uuid} in ${reg.name} (${resp.status})`);
  const bytes = new Uint8Array(await resp.arrayBuffer());
  const m = JSON.parse(new TextDecoder().decode(bytes)) as DropManifest;
  if (m.uuid !== uuid) throw new Error(`manifest の uuid(${m.uuid})が ${uuid} と違う`);
  if (!DROP_NAME_RE.test(m.name ?? "")) throw new Error(`manifest の name の形が違う: ${m.name}`);
  if (!Array.isArray(m.entries) || m.entries.length === 0) {
    throw new Error(`drop ${uuid} has no entries`);
  }
  return { manifest: m, bytes };
}
/**
 * registry の指定があればそこ。無ければ一覧に順に訊いて、最初に持っていたところ。
 * uuid は一つなので、取り違えは起きない。
 */
export async function findDrop(uuid: string, registryName?: string): Promise<{ reg: Registry; manifest: DropManifest; bytes: Uint8Array }> {
  if (registryName) {
    const reg = registryByName(registryName);
    return { reg, ...(await fetchDropManifest(reg, uuid)) };
  }
  const misses: string[] = [];
  for (const reg of listRegistries()) {
    try {
      return { reg, ...(await fetchDropManifest(reg, uuid)) };
    } catch (e) {
      misses.push(String((e as Error)?.message ?? e));
    }
  }
  throw new Error(`どの registry にも ${uuid} が無い(${misses.join(" / ")})`);
}

/** 手元の棚(127.0.0.1 / localhost)か。配られたものは、黙って入れ替えない */
export function isLocalRegistry(r: Registry): boolean {
  try {
    const h = new URL(r.base).hostname;
    return h === "127.0.0.1" || h === "localhost" || h === "[::1]" || h === "::1";
  } catch {
    return false;
  }
}
