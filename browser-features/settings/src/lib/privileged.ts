// SPDX-License-Identifier: MPL-2.0
// about:nora:settings は system principal で開くので、Services と noraneko の module に直接触れる
// (about:config / about:preferences と同じ)。無い環境(vite で単体表示など)では null。

declare const Services: any;
declare const ChromeUtils: any;

export interface PrefsApi {
  getBoolPref(key: string, fallback?: boolean): boolean;
  setBoolPref(key: string, value: boolean): void;
  getStringPref(key: string, fallback?: string): string;
  setStringPref(key: string, value: string): void;
}

export const prefsApi: PrefsApi | null =
  typeof Services !== "undefined" ? (Services?.prefs ?? null) : null;

export const readBool = (key: string, fallback = false): boolean =>
  prefsApi ? prefsApi.getBoolPref(key, fallback) : fallback;

export const readString = (key: string, fallback = ""): string =>
  prefsApi ? prefsApi.getStringPref(key, fallback) : fallback;

// ---- 三つそろった同じ答え(modules/SameAnswers.sys.mts、docs/decisions/0022) ----
export interface Same {
  id: string;
  kind: "zoom" | "notifications" | "geo" | "camera" | "microphone" | "passwords";
  value: number;
  now: number;
  sites: string[];
}
export interface SameApi {
  lookAll(): Promise<Same[]>;
  everywhere(same: Same): Promise<() => Promise<void>>;
  leave(same: Same): void;
}
export const sameApi: SameApi | null =
  typeof ChromeUtils !== "undefined" ? ChromeUtils.importESModule("resource://noraneko/modules/SameAnswers.sys.mjs") : null;

/** トラブルシューティングモードか。猫の機能と drops は休んでいる(docs/decisions/0021) */
export const resting: boolean = typeof Services !== "undefined" && !!Services?.appinfo?.inSafeMode;

// ---- Drops の約束の型は spec/types.ts に一つだけある。入れる側(modules/drops)と同じものを読む ----
import type {
  AttestationCheck,
  CatalogItem,
  DepRef,
  DropInspection,
  DropManifest,
  DropStartupEntry,
  DropStartupReport,
  InspectedDep,
  InstalledDrop,
  Registry,
} from "../../../../spec/types.ts";
export type {
  AttestationCheck,
  CatalogItem,
  DepRef,
  DropInspection,
  DropManifest,
  DropStartupEntry,
  DropStartupReport,
  InspectedDep,
  InstalledDrop,
  Registry,
};
/** 一枚の entry(DropInspection の entries の一つ) */
export type InspectedEntry = DropInspection["entries"][number];

export interface DropsApi {
  listRegistries(): Registry[];
  addRegistry(r: Registry): void;
  removeRegistry(name: string): void;
  inspectDrop(ref: string, registry?: string): Promise<DropInspection>; // ref = uuid
  parseUuid(ref: string): string;
  /** 入れる前に、落としてある bytes をもう一度照らす(入れない) */
  verifyDrop(inspected: DropInspection): Promise<{ ok: boolean; checked: number; bad: string[] }>;
  installDrop(inspected: DropInspection): Promise<string[]>;
  removeDrop(ref: string): Promise<void>;
  listDrops(): Record<string, InstalledDrop>;
  listCatalog(): Promise<{ items: CatalogItem[]; failed: { registry: string; reason: string }[] }>;
  /** 起動時にどれが起きて、どれが転んだか。console を読まずに済むように */
  getStartupReport(): DropStartupReport;
}

export const dropsApi: DropsApi | null = (() => {
  try {
    return typeof ChromeUtils !== "undefined"
      ? (ChromeUtils.importESModule("resource://noraneko/modules/Drops.sys.mjs") as DropsApi)
      : null;
  } catch {
    return null;
  }
})();

/** 判が全部通っているか(無いときは「通っていない」扱い) */
export const allAttested = (d: DropInspection): boolean =>
  d.attestations.length > 0 && d.attestations.every((a) => a.ok);
