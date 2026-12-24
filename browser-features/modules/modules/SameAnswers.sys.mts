// SPDX-License-Identifier: MPL-2.0
//
// サイトごとに出した同じ答えが三つそろったら、「どのサイトでも、そうする?」と一度だけ言えるように数える
// (docs/decisions/0022)。
//
// - 猫は何も記録しない。Firefox がもうサイトごとに覚えているもの(拡大、断った許可、「このサイトでは保存しない」)を、
//   その場で数える。覚えておくのは、もう言ったことと、「このままでいい」と返されたことだけ。
// - 言うのは、その人が自分の手で出した答えのことだけ。使ったことのない機能は、薦めない(0012)。
// - 言う所は二つ: アドレスバーの中(features/same-answer、三つめを出したそのとき一度だけ)と、設定の頁。

export type Kind = "zoom" | "notifications" | "geo" | "camera" | "microphone" | "passwords";

export interface Same {
  /** 「zoom:1.2」。もう言ったかは、これで覚える */
  id: string;
  kind: Kind;
  value: number;
  /** その答えを出したサイト。名前の順 */
  sites: string[];
}

/** いくつそろったら言うか */
export const ENOUGH = 3;

/** 聞かれたとき断る、の値(nsIPermissionManager.DENY_ACTION) */
const DENY = 2;
const PERMISSIONS: Partial<Record<Kind, string>> = {
  notifications: "desktop-notification",
  geo: "geo",
  camera: "camera",
  microphone: "microphone",
};
const KINDS: Kind[] = ["zoom", "notifications", "geo", "camera", "microphone", "passwords"];

const ZOOM = "browser.content.full-zoom";
const PASSWORDS = "signon.rememberSignons";
/** もうアドレスバーで言ったもの / 「このままでいい」と返されたもの */
const SAID = "noraneko.same.said";
const LEFT = "noraneko.same.left";

/**
 * 三つ以上のサイトで同じで、ほかの答えを全部合わせたより多いなら、その答え。割れているなら、まだ言わない。
 * others は、名前の分からない別の答えの数。
 */
export function agreed(answers: { site: string; value: number }[], others = 0): { value: number; sites: string[] } | null {
  const by = new Map<number, Set<string>>();
  for (const { site, value } of answers) by.set(value, (by.get(value) ?? new Set()).add(site));
  const all = [...by.values()].reduce((n, sites) => n + sites.size, others);
  for (const [value, sites] of by) {
    if (sites.size >= ENOUGH && sites.size * 2 > all) return { value, sites: [...sites].sort() };
  }
  return null;
}

/** www.example.com と example.com は、同じ一つのサイト */
function siteOf(host: string): string {
  try {
    return Services.eTLD.getBaseDomainFromHost(host);
  } catch {
    return host; // IP、localhost
  }
}

const cps = () => (Cc as any)["@mozilla.org/content-pref/service;1"].getService((Ci as any).nsIContentPrefService2);

/** サイトごとの拡大と、どのサイトでも、のほう */
function zooms(): Promise<{ everywhere: number; answers: { site: string; value: number }[] }> {
  return new Promise((resolve) => {
    let everywhere = 1;
    const answers: { site: string; value: number }[] = [];
    cps().getByName(ZOOM, null, {
      handleResult: ({ domain, value }: { domain: string | null; value: number }) => {
        const rounded = Math.round(value * 100) / 100;
        if (domain) answers.push({ site: siteOf(domain), value: rounded });
        else everywhere = rounded;
      },
      handleCompletion: () => resolve({ everywhere, answers }),
      handleError: (e: unknown) => console.warn("[noraneko-same] 拡大を読めなかった", e),
    });
  });
}

const setZoom = (value: number): Promise<void> =>
  new Promise((resolve, reject) =>
    cps().setGlobal(ZOOM, value, (Cu as any).createLoadContext(), { handleCompletion: () => resolve(), handleError: reject }));

const permissionPref = (kind: Kind) => `permissions.default.${PERMISSIONS[kind]}`;

/** 答えがそろっていて、まだ「どのサイトでも」そうなっていないもの */
async function count(kind: Kind): Promise<{ value: number; sites: string[] } | null> {
  if (kind === "zoom") {
    const { everywhere, answers } = await zooms();
    const same = agreed(answers);
    return same && same.value !== everywhere ? same : null;
  }
  if (kind === "passwords") {
    if (!Services.prefs.getBoolPref(PASSWORDS, true)) return null;
    // 覚えさせているサイトは数だけ聞く(中身を開けると、マスターパスワードを訊かれる)
    const kept = await (Services as any).logins.countLoginsAsync("", "", "");
    const never: string[] = (Services as any).logins.getAllDisabledHosts();
    return agreed(never.map((origin) => ({ site: siteOf(new URL(origin).hostname), value: DENY })), kept);
  }
  if (Services.prefs.getIntPref(permissionPref(kind), 0) === DENY) return null;
  // その場かぎりの答えと、プライベートな窓の答えは入れない
  const answers = (Services as any).perms.getAllByTypes([PERMISSIONS[kind]])
    .filter((p: any) => p.expireType === 0 && !p.principal.privateBrowsingId && p.principal.host)
    .map((p: any) => ({ site: siteOf(p.principal.host), value: p.capability }));
  const same = agreed(answers);
  return same?.value === DENY ? same : null; // 「どのサイトでも許す」は、言わない
}

const listed = (pref: string): string[] => Services.prefs.getStringPref(pref, "").split(",").filter(Boolean);
const list = (pref: string, id: string): void => {
  if (!listed(pref).includes(id)) Services.prefs.setStringPref(pref, [...listed(pref), id].join(","));
};

/** そろっているもの。「このままでいい」と返されたものは出さない */
export async function look(kind: Kind): Promise<Same | null> {
  const same = await count(kind);
  if (!same) return null;
  const id = `${kind}:${same.value}`;
  return listed(LEFT).includes(id) ? null : { id, kind, ...same };
}

export async function lookAll(): Promise<Same[]> {
  const all = await Promise.all(KINDS.map((kind) => look(kind).catch((e) => (console.error("[noraneko-same]", kind, e), null))));
  return all.filter((s) => s !== null);
}

/** アドレスバーでは、一つのことを一度だけ。初めてなら true */
export function sayOnce({ id }: Same): boolean {
  if (listed(SAID).includes(id)) return false;
  list(SAID, id);
  return true;
}

/** このままでいい。設定の頁でも、もう出さない */
export const leave = ({ id }: Same): void => list(LEFT, id);

/** どのサイトでも、そうする。返り値で、もとに戻す(戻したら、もう言わない) */
export async function everywhere(same: Same): Promise<() => Promise<void>> {
  const { kind, value } = same;
  let back: () => unknown;
  if (kind === "zoom") {
    const before = (await zooms()).everywhere;
    await setZoom(value);
    back = () => setZoom(before);
  } else {
    const pref = kind === "passwords" ? PASSWORDS : permissionPref(kind);
    if (kind === "passwords") Services.prefs.setBoolPref(pref, false);
    else Services.prefs.setIntPref(pref, DENY);
    back = () => Services.prefs.clearUserPref(pref);
  }
  return async () => {
    await back();
    leave(same);
  };
}

/** 答えが一つ出るたびに、何の答えかを知らせる。返り値で外す */
export function watch(onAnswer: (kind: Kind) => void): () => void {
  const zoomed = {
    onContentPrefSet: (domain: string | null, _name: string, _value: number, isPrivate: boolean) => {
      if (domain && !isPrivate) onAnswer("zoom");
    },
    onContentPrefRemoved: () => {},
  };
  const kinds = Object.entries(PERMISSIONS) as [Kind, string][];
  const observer = (subject: any, topic: string, data: string) => {
    if (topic === "passwordmgr-storage-changed") {
      if (data === "hostSavingDisabled") onAnswer("passwords");
      return;
    }
    if (data !== "added" && data !== "changed") return;
    const { type } = subject.QueryInterface((Ci as any).nsIPermission);
    const kind = kinds.find(([, t]) => t === type)?.[0];
    if (kind) onAnswer(kind);
  };
  const topics = ["perm-changed", "passwordmgr-storage-changed"];
  cps().addObserverForName(ZOOM, zoomed);
  for (const topic of topics) Services.obs.addObserver(observer as any, topic);
  return () => {
    cps().removeObserverForName(ZOOM, zoomed);
    for (const topic of topics) Services.obs.removeObserver(observer as any, topic);
  };
}
