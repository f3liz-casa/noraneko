// SPDX-License-Identifier: MPL-2.0

/**
 * 同じサイトのアカウントを、コンテナーで切り替える。
 *
 * アドレスバーのコンテナーの印を押すと、いまのサイトで使っているコンテナーが並び、選ぶと同じページを
 * そのコンテナーで見る。コンテナー無しのタブには Firefox が印を出さないので、ほかのコンテナーでも
 * 使っているサイトに限って「ふだんのアカウント」の印を足す。何も新しく覚えない(cookie とタブから毎回数える)。
 *
 * なぜ drop でなく本体か: docs/decisions/0010
 */

import { needsMark, siteAccounts } from "./ops/accounts.ts";
import { containers, currentPage, enabled, usedBy, watch } from "./io/containers.ts";
import { createMark } from "./ui/mark.ts";
import { installMenu } from "./ui/menu.ts";

export function init(): void {
  // private な窓にコンテナーは無い
  if ((window as any).PrivateBrowsingUtils.isWindowPrivate(window)) return;
  const mark = createMark();
  if (!mark) return;

  const refresh = () => {
    const page = enabled() ? currentPage() : null;
    if (!page || page.userContextId !== 0) return mark.show(false);
    const ids = containers().map((c) => c.id);
    mark.show(needsMark(0, siteAccounts(0, ids, usedBy(page.site, ids))));
  };

  const removeMenu = installMenu(mark.node);
  const unwatch = watch(refresh);
  refresh();

  window.addEventListener(
    "unload",
    () => {
      unwatch();
      removeMenu();
      mark.remove();
    },
    { once: true },
  );
}

export function _metadata() {
  return { moduleName: "site-accounts", dependencies: [], softDependencies: ["tabbrowser"] };
}
