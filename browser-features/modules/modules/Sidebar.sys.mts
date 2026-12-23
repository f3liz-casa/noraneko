// SPDX-License-Identifier: MPL-2.0
//
// サイドバーは、呼んだら一枚だけ。ふだんは何も置かない(docs/decisions/0019)。
//
// - 絵の並ぶ細い列(launcher)と、ツールバーの左端のボタンを、初めは出さない。中身は栞と履歴だけ。
// - 置くのは既定値だけ。人が選んだ値は、いつもそちらが勝つ。
// - Firefox は自分で決めた並びを「人の値」として profile に書く。そのままだと既定値が届かないので、
//   Firefox が書いたのとまったく同じものだけを、一度だけ片づける(moveIn)。
//
// 縦のタブも、このサイドバーに乗っている。Firefox はボタンが無いと縦のタブを横に戻すが、
// タブがいつも見えているなら、ボタンは要らない。タブごと隠す選びかたをした人にだけ、出す道としてボタンを置く。

const BUTTON = "sidebar-button";
const VERTICAL = "sidebar.verticalTabs";
const VISIBILITY = "sidebar.visibility";
const TOOLS = "sidebar.main.tools";
const LAYOUT = "browser.uiCustomization.state";
const MOVED_IN = "noraneko.sidebar.movedIn";

const OURS = ["bookmarks", "history"];
/** SidebarManager.sys.mjs の DEFAULT_LAUNCHER_TOOLS と、あとから足す分(sidebar.newTool.migration.*) */
const THEIRS = ["aichat", "bookmarks", "history", "syncedtabs"];
const THEIRS_SOMETIMES = ["opentabs", "passwords", "resourcemonitor", "widgets"];

/**
 * Firefox が書いた道具の並びなら、栞と履歴だけにしたもの。人が選んだ並びなら null。
 * 拡張のサイドバーは、入れた人のものなので残す。
 */
export function lighterTools(written: string): string | null {
  const tools = written.split(",").filter(Boolean);
  if (!THEIRS.every((tool) => tools.includes(tool))) return null; // 一つでも外してあれば、人が触っている
  const extra = tools.filter((tool) => !THEIRS.includes(tool) && !THEIRS_SOMETIMES.includes(tool));
  return [...OURS, ...extra].join(",");
}

/** 保存してあるツールバーから、Firefox が置いたままの(端の)ボタンを外す。動かしてあれば null */
export function withoutButton(layout: string): string | null {
  try {
    const state = JSON.parse(layout);
    const bar: string[] = state.placements["nav-bar"];
    if (bar[0] !== BUTTON && bar.at(-1) !== BUTTON) return null;
    state.placements["nav-bar"] = bar.filter((id) => id !== BUTTON);
    return JSON.stringify(state);
  } catch {
    return null;
  }
}

/** 列やタブを、ボタンで出し入れする選びかた */
const byButton = (visibility: string): boolean => visibility === "hide-on-close" || visibility === "hide-sidebar";

/** すでに使っている profile を、一度だけ */
function moveIn(): void {
  const { prefs } = Services;
  if (prefs.getBoolPref(MOVED_IN, false)) return;
  prefs.setBoolPref(MOVED_IN, true);

  const tools = lighterTools(prefs.getStringPref(TOOLS, ""));
  if (tools === OURS.join(",")) prefs.clearUserPref(TOOLS);
  else if (tools) prefs.setStringPref(TOOLS, tools);

  const vertical = prefs.getBoolPref(VERTICAL, false);
  if (!vertical) prefs.clearUserPref(VISIBILITY); // 横のタブでは、Firefox がいつも hide-on-close を書いていた
  if (vertical && byButton(prefs.getStringPref(VISIBILITY))) return;
  const layout = withoutButton(prefs.getCharPref(LAYOUT, ""));
  if (layout) prefs.setCharPref(LAYOUT, layout);
}

/** 最初の窓が開く前に一度だけ(NoranekoStartup) */
export function settleSidebar(): void {
  const { prefs } = Services;
  const defaults = prefs.getDefaultBranch("");
  defaults.setStringPref(VISIBILITY, "hide-launcher");
  defaults.setStringPref(TOOLS, OURS.join(","));
  // 新しい道具が、自分から並びに入ってこないように。もう知らせた、と言っておく
  for (const pref of defaults.getChildList("sidebar.newTool.migration.")) {
    defaults.setStringPref(pref, JSON.stringify({ ...JSON.parse(defaults.getStringPref(pref)), alreadyShown: true }));
  }
  moveIn();

  const { CustomizableUI } = ChromeUtils.importESModule(
    "moz-src:///browser/components/customizableui/CustomizableUI.sys.mjs" as any,
  ) as any;
  const bar = CustomizableUI.AREA_NAVBAR;
  CustomizableUI.registerArea(bar, {
    defaultPlacements: CustomizableUI.getDefaultPlacementsForArea(bar).filter((id: string) => id !== BUTTON),
  });

  const placed = () => !!CustomizableUI.getPlacementOfWidget(BUTTON);
  const now = () => ({ vertical: prefs.getBoolPref(VERTICAL, false), visibility: prefs.getStringPref(VISIBILITY) });
  let last = now();
  let across = last.vertical ? "" : last.visibility; // 横のタブのときの選びかた

  // Firefox が書き終えてから、一度に見る
  let waiting = false;
  const follow = () => {
    if (waiting) return;
    waiting = true;
    Promise.resolve().then(() => {
      waiting = false;
      // 縦から横へ戻ると、Firefox は細い列を出す値を書く。選んだことの無い人には、出さない
      const turned = last.vertical && !prefs.getBoolPref(VERTICAL, false);
      if (turned && prefs.getStringPref(VISIBILITY) === "hide-on-close" && across !== "hide-on-close") prefs.clearUserPref(VISIBILITY);
      last = now();
      if (!last.vertical) across = last.visibility;
      const start = prefs.getBoolPref("sidebar.position_start", true);
      if (byButton(last.visibility) && !placed()) CustomizableUI.addWidgetToArea(BUTTON, bar, start ? 0 : undefined);
    });
  };
  prefs.addObserver(VISIBILITY, follow);
  prefs.addObserver(VERTICAL, follow);

  // ボタンを外しても、縦のタブは縦のまま。隠れたタブが出せなくならないように、出しておくだけ
  CustomizableUI.addListener({
    onWidgetRemoved(id: string) {
      if (id !== BUTTON) return;
      Promise.resolve().then(() => {
        const { vertical, visibility } = now();
        if (placed() || !byButton(visibility)) return;
        if (vertical) prefs.setStringPref(VISIBILITY, "always-show");
        else prefs.clearUserPref(VISIBILITY);
      });
    },
  });
  Services.obs.addObserver(onWindow, "browser-delayed-startup-finished");
}

function onWindow(win: any): void {
  const { SidebarController } = win;
  // 縦のタブを横に戻す、Firefox の決まり(上の onWidgetRemoved が代わり)
  SidebarController.SidebarManager.onWidgetRemoved = () => {};
  // 一枚の題から移れる先。Firefox は選んでいない道具まで全部並べるので、選んだものと、いま開いているものだけに
  const all = SidebarController.getRevampSwitcherItems;
  SidebarController.getRevampSwitcherItems = async function () {
    const off = this.getTools().filter((tool: any) => tool.disabled && tool.view !== this.currentID).map((tool: any) => tool.view);
    return (await all.call(this)).filter(({ view }: { view: string }) => !off.includes(view));
  };
}
