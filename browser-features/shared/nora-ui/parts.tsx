// SPDX-License-Identifier: MPL-2.0
// 頁の部品。どの頁も同じ形で、同じ場所に同じものがある(伝わるデザインの「繰り返す」)。
//
//   Page        頭(題は左上、裏を見るは右上)と、中身。rail があればレールと一枚
//   Rail        左の一覧。いまの場所は aria-current(節は "page"、節の中で読んでいる所は "location")
//   Group       まとまり。薄い塗りと余白だけ。ura なら「裏」にだけ出る(灰色の地)
//   Row         一行: 名前・説明・(裏で)pref の名前、右に操作
//   Switch      on/off(role=switch)
//   Mark        ✓ と !。色だけに頼らない
//   Tile        絵の無いものの頭文字(六色から名前で決める)

import { Fragment, type ComponentChildren } from "preact";
import { tintOf } from "./tokens.ts";
import { useUra } from "./ura.ts";
import { t } from "./i18n/mod.ts";

export type RailItem = {
  id: string;
  label: string;
  href?: string;
  onClick?: () => void;
  current?: boolean;
  /** 数(棚の件数など) */
  n?: number;
  /** 目を引きたい数(新しい版など)。強調色で */
  badge?: number;
  sub?: RailItem[];
};

export function Page({ title, sub, end, rail, children }: {
  title: string;
  sub?: string;
  /** 頭の右、裏を見るの左に置くもの */
  end?: ComponentChildren;
  rail?: RailItem[];
  children: ComponentChildren;
}) {
  return (
    <main class="nu-page">
      <header class="nu-head">
        <span class="nu-mark-page" aria-hidden="true" />
        <h1>{title}</h1>
        {sub && <span class="nu-sub">{sub}</span>}
        <span class="nu-end">
          {end}
          <UraToggle />
        </span>
      </header>
      {rail ? (
        <div class="nu-frame">
          <Rail items={rail} />
          <div>{children}</div>
        </div>
      ) : children}
    </main>
  );
}

export function Rail({ items }: { items: RailItem[] }) {
  return (
    <nav class="nu-rail">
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

function RailLink({ item, depth }: { item: RailItem; depth: number }) {
  const inner = (
    <>
      <span>{item.label}</span>
      {item.badge ? <span class="nu-mark caution">{item.badge}</span>
        : item.n !== undefined ? <span class="nu-n">{item.n}</span> : null}
    </>
  );
  // 二段目より深いものは「節の中で、いま読んでいる所」
  const cur = item.current ? { "aria-current": depth >= 2 ? ("location" as const) : ("page" as const) } : {};
  return item.href && !item.onClick
    ? <a class="nu-rail-item" href={item.href} {...cur}>{inner}</a>
    : <button type="button" class="nu-rail-item" onClick={item.onClick} {...cur}>{inner}</button>;
}

export function UraToggle() {
  const [on, set] = useUra();
  return (
    <button type="button" class="nu-ura-toggle" onClick={() => set(!on)} aria-pressed={on} title={t("ura.hint")}>
      {t("ura.toggle")}
      <span class="nu-switch" aria-hidden="true" data-on={String(on)} />
    </button>
  );
}

export function Group({ id, title, hint, ura, children }: {
  id?: string;
  title: string;
  hint?: string;
  /** 裏にだけ出す(開発者向け) */
  ura?: boolean;
  children: ComponentChildren;
}) {
  return (
    <section id={id} class={`nu-group${ura ? " nu-ura-only" : ""}`}>
      <h2>{ura ? `${t("ura.label")} · ${title}` : title}</h2>
      {hint && <p class="nu-hint">{hint}</p>}
      {children}
    </section>
  );
}

export function Row({ label, desc, prefKey, value, children }: {
  label: string;
  desc?: string;
  /** 裏で見せる pref の名前 */
  prefKey?: string;
  /** 裏で見せる、いまの値 */
  value?: unknown;
  children?: ComponentChildren;
}) {
  return (
    <div class="nu-row">
      <span class="nu-text">
        <span class="nu-label">{label}</span>
        {desc && <span class="nu-desc">{desc}</span>}
        {prefKey && <code class="nu-key">{prefKey}{value !== undefined ? ` = ${JSON.stringify(value)}` : ""}</code>}
      </span>
      {children}
    </div>
  );
}

export function Switch({ checked, onChange, disabled, label }: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  /** 読み上げ用の名前 */
  label: string;
}) {
  return (
    <button
      type="button"
      class="nu-switch"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
    />
  );
}

export function Mark({ kind, children }: { kind: "ok" | "caution"; children: ComponentChildren }) {
  return <span class={`nu-mark ${kind}`}>{children}</span>;
}

export function Tile({ name, icon, size }: { name: string; icon?: string | null; size?: string }) {
  const style = size ? { width: size, height: size } : undefined;
  if (icon) return <img class="nu-tile" src={icon} alt="" style={style} />;
  return <span class={`nu-tile nu-tint-${tintOf(name)}`} style={style} aria-hidden="true">{[...name][0] ?? "?"}</span>;
}
