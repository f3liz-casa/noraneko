// SPDX-License-Identifier: MPL-2.0
// 頁の部品。どの頁も同じ形で、同じ場所に同じものがある(伝わるデザインの「繰り返す」)。
//
//   Page        頭(題は左上、裏を見るは右上)と、中身。左の一覧(Rail.tsx)があれば、それと一枚
//   Group       まとまり。薄い塗りと余白だけ。ura なら「裏」にだけ出る(灰色の地)
//   Row         一行: 名前・説明・(裏で)pref の名前、右に操作
//   Switch      on/off(role=switch)
//   Mark        ✓ と ! の絵(tokens.ts の ICON)。色だけに頼らない
//   Icon        話題の絵。Firefox の絵を、字の色で
//   Tile        絵の無いものの頭文字(六色から名前で決める)

import type { ComponentChildren } from "preact";
import { tintOf } from "./tokens.ts";
import { useUra } from "./ura.ts";
import { t } from "./i18n/mod.ts";

export function Page({ title, sub, end, rail, children }: {
  title: string;
  sub?: string;
  /** 頭の右、裏を見るの左に置くもの */
  end?: ComponentChildren;
  /** 左の一覧(Rail.tsx) */
  rail?: ComponentChildren;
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
          {rail}
          <div>{children}</div>
        </div>
      ) : children}
    </main>
  );
}

/** 字に添える絵。意味は隣の字が言うので、読み上げない。src が空なら、同じ幅の空き */
export const Icon = ({ src }: { src: string }) =>
  src ? <img class="nu-icon" src={src} alt="" /> : <span class="nu-icon" />;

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

export function Row({ id, label, desc, prefKey, value, children }: {
  id?: string;
  label: string;
  desc?: ComponentChildren;
  /** 裏で見せる pref の名前 */
  prefKey?: string;
  /** 裏で見せる、いまの値 */
  value?: unknown;
  children?: ComponentChildren;
}) {
  return (
    <div id={id} class="nu-row">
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

/** 印。絵(✓ / !)は css の ::before。言葉を添えないときは label を渡す(読み上げのために) */
export function Mark({ kind, children, label }: { kind: "ok" | "caution" | "news"; children?: ComponentChildren; label?: string }) {
  if (children === undefined || children === null || children === "") {
    return <span class={`nu-mark ${kind} bare`} role="img" aria-label={label} />;
  }
  return <span class={`nu-mark ${kind}`}>{children}</span>;
}

export function Tile({ name, icon, size }: { name: string; icon?: string | null; size?: string }) {
  const style = size ? { width: size, height: size } : undefined;
  if (icon) return <img class="nu-tile" src={icon} alt="" style={style} />;
  return <span class={`nu-tile nu-tint-${tintOf(name)}`} style={style} aria-hidden="true">{[...name][0] ?? "?"}</span>;
}
