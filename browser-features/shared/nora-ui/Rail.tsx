// SPDX-License-Identifier: MPL-2.0
// 左の一覧。頁 > 節 > 節の中のまとまり、と入れ子にできる。
//
//   いまの場所は aria-current(節は "page"、節の中は見えている先頭が "location")。
//   節の中で画面に見えているものは、全部 data-seen
//
// 言葉の切れ目(BudouX)を連れてくるので、部品(parts.tsx)とは分けてある。一覧の無い頁は読まない。

import { Fragment, type ComponentChildren } from "preact";
import { Icon } from "./parts.tsx";
import { phrases } from "./words.ts";

export type RailItem = {
  id: string;
  label: string;
  /** 頭の絵。"" なら、絵の分だけ空けて字をそろえる */
  icon?: string;
  href?: string;
  onClick?: () => void;
  current?: boolean;
  /** いま画面に見えている(節の中のまとまり) */
  seen?: boolean;
  /** 数(棚の件数など) */
  n?: number;
  /** 目を引きたい数(新しい版など)。知らせの印(↑)で。危険の知らせ(!)とは分ける */
  badge?: number;
  sub?: RailItem[];
};

export function Rail({ items, head }: {
  items: RailItem[];
  /** 一覧の上に置くもの(さがす所) */
  head?: ComponentChildren;
}) {
  return (
    <nav class="nu-rail">
      {head}
      <RailList items={items} depth={0} />
    </nav>
  );
}

/** 一覧は入れ子にできる(頁 > 節 > 節の中のまとまり) */
function RailList({ items, depth }: { items: RailItem[]; depth: number }) {
  return (
    <>
      {items.map((i) => (
        <Fragment key={i.id}>
          <RailLink item={i} depth={depth} />
          {i.sub && i.sub.length > 0 && (
            <div class={`nu-rail-sub nu-rail-d${depth + 1}`}><RailList items={i.sub} depth={depth + 1} /></div>
          )}
        </Fragment>
      ))}
    </>
  );
}

/** 狭い所で折り返すとき、言葉の途中で切れないように、まとまりの間にだけ折れ目を置く */
const words = (text: string): ComponentChildren =>
  phrases(text).map((part, i) => <Fragment key={i}>{i > 0 && <wbr />}{part}</Fragment>);

function RailLink({ item, depth }: { item: RailItem; depth: number }) {
  const inner = (
    <>
      {item.icon !== undefined && <Icon src={item.icon} />}
      <span class="nu-rail-label">{words(item.label)}</span>
      {item.badge ? <span class="nu-mark news">{item.badge}</span>
        : item.n !== undefined ? <span class="nu-n">{item.n}</span> : null}
    </>
  );
  // 読み上げに伝える「いまの場所」は一つ。見えている範囲は data-seen で、絵のほうに
  const cur = {
    ...(item.current && { "aria-current": depth >= 2 ? ("location" as const) : ("page" as const) }),
    ...(item.seen && { "data-seen": "" }),
  };
  return item.href && !item.onClick
    ? <a class="nu-rail-item" href={item.href} {...cur}>{inner}</a>
    : <button type="button" class="nu-rail-item" onClick={item.onClick} {...cur}>{inner}</button>;
}
