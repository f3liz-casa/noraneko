// SPDX-License-Identifier: MPL-2.0

/**
 * 三本線のメニューの項目(docs/decisions/0026)。Firefox の並びと順はそのままで、変えるのは二つだけ:
 *   - 「閉じたタブを開き直す」を、「履歴」の上に。言葉も、することも、タブの右クリックにある Firefox のもの
 *   - 「タブグループ」は、グループがあるときだけ
 *
 * ログインのお願いと、端末の引っ越しの勧めは、声かけなので features/quiet が止める。
 */

const win = window as any;
const doc = document as any;
const WORDS = "tab-context-reopen-closed-tabs";
const GROUPS = "browser.tabs.groups.alternateMenu";

const sessions = () =>
  (ChromeUtils.importESModule("moz-src:///browser/components/sessionstore/SessionStore.sys.mjs" as any) as any).SessionStore;

/** 数えられないときは「ある」。行を出しすぎても困らないが、消すと、行けなくなる */
function hasGroups(): boolean {
  try {
    if (win.gBrowser.getAllTabGroups().length) return true;
    return !win.PrivateBrowsingUtils.isWindowPrivate(window) && sessions().savedGroups.length > 0;
  } catch (e) {
    console.error(e);
    return true;
  }
}

function reopenRow(): any {
  const row = doc.createXULElement("toolbarbutton");
  row.id = "nora-menu-reopen-tab";
  row.className = "subviewbutton";
  row.addEventListener("command", () => win.SessionWindowUI.undoCloseTab(window));
  return row;
}

/**
 * 添えるキー。Ctrl+Shift+T は「最後に閉じたもの」を戻すので、それがこの窓のタブのときだけ、この行と同じことをする。
 * 人が自分でこの行のキーを決めていれば、いつもそれ
 */
function keyFor(): string {
  const store = sessions();
  const last = store.lastClosedActions?.at(-1);
  const same = last?.type === store.LAST_ACTION_CLOSED_TAB && store.getWindowForTabClosedId(last.closedId, true) === window;
  const { ShortcutUtils } = ChromeUtils.importESModule("resource://gre/modules/ShortcutUtils.sys.mjs" as any) as any;
  const read = (id: string): string => {
    const key = doc.getElementById(id);
    return key ? ShortcutUtils.prettifyShortcut(key) : "";
  };
  return read("key_undoCloseTab") || (same ? read("key_restoreLastClosedTabOrWindowOrSession") : "");
}

/** 訳から label だけもらう。右クリックの訳には、下線の字(accesskey)が付いていて、この板には合わない */
async function name(row: any, tabCount: number): Promise<void> {
  const [said] = await doc.l10n.formatMessages([{ id: WORDS, args: { tabCount } }]);
  const label = said?.attributes?.find((a: any) => a.name === "label")?.value;
  if (label) row.setAttribute("label", label);
}

export function init(): void {
  if (!win.toolbar.visible) return; // 小さな窓に、このメニューは無い
  const node = (id: string) => win.PanelMultiView.getViewNode(document, id);
  const view = node("appMenu-mainView");
  const history = node("appMenu-history-button");
  const groups = node("appMenu-tab-groups-button");
  if (!view || !history) return;

  win.MozXULElement.insertFTLIfNeeded("browser/tabContextMenu.ftl");
  const row = reopenRow();
  history.before(row);
  void name(row, 1).catch(console.error);

  view.addEventListener("ViewShowing", (e: any) => {
    if (e.target !== view) return;
    const closed = sessions().getLastClosedTabCount(window);
    row.toggleAttribute("disabled", !closed);
    row.setAttribute("shortcut", closed ? keyFor() : "");
    if (groups) groups.hidden = !Services.prefs.getBoolPref(GROUPS, false) || !hasGroups();
    // 何枚まとめて戻るかで、言いかたが変わる訳がある。決まるまで、板は開くのを待つ
    e.detail.addBlocker(name(row, Math.max(closed, 1)).catch(console.error));
  });
}

export function _metadata() {
  return { moduleName: "app-menu", dependencies: [], softDependencies: [] };
}
