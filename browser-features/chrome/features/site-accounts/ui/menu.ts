// SPDX-License-Identifier: MPL-2.0
// 印を押したときの menu。Firefox の印の menu(コンテナーを追加 / 管理)の頭に、このサイトの分を足す。
// Preact で描かないのは、Firefox の行と同じ menupopup に並べるから(render は、もとの子を消してしまう)。

import { t } from "../../../lib/i18n.ts";
import { NONE, siteAccounts } from "../ops/accounts.ts";
import { boundTo, type Container, containers, currentPage, openedTab, openIn, type Page, unbind, usedBy } from "../io/containers.ts";

const NATIVE_ID = "userContext-indicator-menu";
const OWN_ID = "nora-site-accounts-menu";
const ROW = "data-nora-site-accounts"; // 足した行の目印。閉じたら消す

const doc = document as any;

function row(tag: string, attrs: Record<string, string> = {}, onCommand?: () => void): any {
  const el = doc.createXULElement(tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  if (onCommand) el.addEventListener("command", onCommand);
  return el;
}

function rowsFor(page: Page): any[] {
  const all = containers();
  const byId = new Map<number, Container>(all.map((c) => [c.id, c]));
  const nameOf = (id: number) => byId.get(id)?.name ?? t("site-accounts.none");
  const ids = all.map((c) => c.id);
  const { used, others } = siteAccounts(page.userContextId, ids, usedBy(page.site, ids));
  const bound = boundTo(page);

  const item = (id: number) => {
    const name = nameOf(id);
    const here = id === page.userContextId;
    const label = here
      ? t("site-accounts.here", { name })
      : openedTab(page, id)
        ? t("site-accounts.opened", { name })
        : name;
    const el = row("menuitem", { label, "data-usercontextid": String(id) }, () => openIn(page, id));
    // 結んであるサイトは、結んだ先のほかでは開けない(Firefox が移し直す)。選べない形で見せる
    if (here || (bound !== null && id !== bound)) el.setAttribute("disabled", "true");
    const c = byId.get(id);
    if (c) el.classList.add("menuitem-iconic", `identity-color-${c.color}`, `identity-icon-${c.icon}`);
    return el;
  };

  const rows = [row("menuitem", { label: t("site-accounts.title", { site: page.site }), disabled: "true" }), ...used.map(item)];
  if (others.length > 0) {
    const menu = row("menu", { label: t("site-accounts.others") });
    const popup = row("menupopup");
    popup.append(...others.map(item));
    menu.append(popup);
    rows.push(menu);
  }
  if (bound !== null) {
    rows.push(row("menuitem", { label: t("site-accounts.unbind", { name: nameOf(bound) }) }, () => unbind(page)));
  }
  return rows;
}

/** 印(自分の mark と、Firefox の印)から開く menu を用意する。返り値で外す */
export function installMenu(mark: any): () => void {
  const icons = document.getElementById("userContext-icons") as any;
  let popup = document.getElementById(NATIVE_ID) as any;
  const own = !popup;
  if (own) {
    // 印に menu が付く前の Firefox
    popup = row("menupopup", { id: OWN_ID });
    document.getElementById("mainPopupSet")!.append(popup);
  }

  const clear = () => popup.querySelectorAll(`:scope > [${ROW}]`).forEach((el: Element) => el.remove());
  const onShowing = (event: Event) => {
    if (event.target !== popup) return; // 中の submenu
    clear();
    const page = currentPage();
    if (!page) return;
    const rows = rowsFor(page);
    if (!own) rows.push(row("menuseparator"));
    for (const el of rows) el.setAttribute(ROW, "true");
    popup.prepend(...rows);
  };
  const onHidden = (event: Event) => {
    if (event.target !== popup) return;
    mark.removeAttribute("open");
  };
  const openFrom = (anchor: any) => (event: MouseEvent) => {
    if (event.button !== 0) return;
    if (anchor === mark) mark.setAttribute("open", "true");
    popup.openPopup(anchor, "after_start", 0, 0, false, false, event);
  };
  const onMark = openFrom(mark);
  const onIcons = openFrom(icons);

  popup.addEventListener("popupshowing", onShowing);
  popup.addEventListener("popuphidden", onHidden);
  mark.addEventListener("click", onMark);
  if (own) icons.addEventListener("click", onIcons); // 本家の menu があるときは、本家が開く

  return () => {
    clear();
    popup.removeEventListener("popupshowing", onShowing);
    popup.removeEventListener("popuphidden", onHidden);
    mark.removeEventListener("click", onMark);
    icons.removeEventListener("click", onIcons);
    if (own) popup.remove();
  };
}
