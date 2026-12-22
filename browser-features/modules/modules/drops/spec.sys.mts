// SPDX-License-Identifier: MPL-2.0
// このファイルは tools/scripts/gen-spec.rb が spec/drops.json から書いた。手で直さず、元を直して `deno task spec:gen`

/** spec/drops.json の版。足すのは minor、変えるのは major */
export const SPEC_VERSION = "1.0";

/** registry の名前 */
export const REGISTRY_NAME_RE = /^[a-z0-9][a-z0-9._-]{0,31}$/;
/** drop の札(registry の中の dir の名前) */
export const DROP_NAME_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/;
/** drop の正体。小文字 */
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** 配る版。dl の /drop/<uuid>/v/<semver>/ */
export const SEMVER_RE = /^\d+\.\d+\.\d+$/;

/** resource:// の別名。版を含めるのは、module cache が URL 単位で、同じ session で版を替えたとき古いのが残らないように */
const sanitize = (s: string): string => s.replace(/[^a-z0-9]/gi, "-").toLowerCase();
/** drop の xpi の root。入れる側が張り、build-drop が parent/child の URL をこれに書き換える */
export const dropAlias = (uuid: string, version: string): string => sanitize(`noraneko-drop-${uuid}-${version}`);
/** library drop の root。入れる側が張り、build.ts が lib.js と wasm/ をここから読む */
export const depAlias = (uuid: string, version: string): string => sanitize(`noraneko-dep-${uuid}-${version}`);
