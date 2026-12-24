// SPDX-License-Identifier: MPL-2.0
// 機能をさがす。左の一覧の上に一行だけ。書くと、右の一枚が「合うもの」に替わる。
// 書くまでは何も出さない。書いた言葉は、どこにも送らないし、残さない。

import type { ComponentChildren, RefObject } from "preact";
import { t } from "@nora/shared/nora-ui/i18n/mod.ts";
import { openPrefs } from "../firefox/host.ts";
import type { Feature } from "./features.ts";
import type { Hit } from "./match.ts";

export function FindBox({ box, value, onInput, onFocus, onOpenFirst, onLeave }: {
  box: RefObject<HTMLInputElement>;
  value: string;
  onInput: (q: string) => void;
  onFocus: () => void;
  onOpenFirst: () => void;
  onLeave: () => void;
}) {
  const onKeyDown = (e: KeyboardEvent) => {
    // 変換の途中の Enter と Esc と矢印は、変換のもの
    if (e.isComposing) return;
    if (e.key === "Enter") onOpenFirst();
    else if (e.key === "Escape") onLeave();
    else if (e.key === "ArrowDown") document.querySelector<HTMLElement>(".nf-hit")?.focus();
    else return;
    e.preventDefault();
  };
  return (
    <div class="nf-find" role="search">
      <input
        ref={box}
        type="search"
        value={value}
        placeholder={t("settings.find.label")}
        aria-label={t("settings.find.label")}
        autocomplete="off"
        spellcheck={false}
        onInput={(e) => onInput(e.currentTarget.value)}
        onFocus={onFocus}
        onKeyDown={onKeyDown}
      />
    </div>
  );
}

/** 合った所だけ、頁の色の字に */
function marked(title: string, marks: [number, number][]): ComponentChildren {
  const out: ComponentChildren[] = [];
  let at = 0;
  for (const [from, to] of marks) {
    if (to <= at) continue;
    out.push(title.slice(at, Math.max(from, at)), <mark>{title.slice(Math.max(from, at), to)}</mark>);
    at = to;
  }
  return [...out, title.slice(at)];
}

export function Found({ query, hits, onPick, onLeave }: {
  query: string;
  /** まだ集めているあいだは null */
  hits: Hit<Feature>[] | null;
  onPick: (f: Feature) => void;
  onLeave: () => void;
}) {
  const onKeyDown = (e: KeyboardEvent) => {
    const rows = Array.from(document.querySelectorAll(".nf-hit")) as HTMLElement[];
    const at = rows.indexOf(document.activeElement as HTMLElement);
    if (e.key === "ArrowDown") rows[Math.min(at + 1, rows.length - 1)]?.focus();
    else if (e.key === "ArrowUp" && at > 0) rows[at - 1].focus();
    else if (e.key === "ArrowUp" || e.key === "Escape") onLeave();
    else return;
    e.preventDefault();
  };
  return (
    <section onKeyDown={onKeyDown}>
      <h2 class="nf-title" role="status">{hits ? t("settings.find.title", { q: query }) : t("settings.find.reading")}</h2>
      {hits && hits.length > 0 && (
        <ul class="nu-group nf-hits">
          {hits.map(({ doc, marks }) => (
            <li key={doc.id}>
              <button type="button" class="nf-hit" data-id={doc.id} onClick={() => onPick(doc)}>
                <span class="nf-hit-title">{marked(doc.title, marks)}</span>
                {doc.keys && <kbd>{doc.keys}</kbd>}
                <span class="nf-hit-where">{doc.where}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {hits && hits.length === 0 && (
        <>
          <p class="nf-hint">{t("settings.find.none")}</p>
          <a class="nf-more" href="about:preferences" onClick={(e) => { e.preventDefault(); openPrefs(); }}>
            {t("settings.find.inFirefox")}
          </a>
        </>
      )}
    </section>
  );
}
