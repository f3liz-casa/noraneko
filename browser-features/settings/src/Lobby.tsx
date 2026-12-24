// SPDX-License-Identifier: MPL-2.0
// 設定のロビー。扉が四つ(いつ触るか)と、それぞれの顔になる四枚の名前だけ。設定そのものは、一つも置かない。
// 扉を押せば章の頭へ、名前を押せばその一枚へ(docs/decisions/0023)。

import { Icon } from "@nora/shared/nora-ui/parts.tsx";
import { t } from "@nora/shared/nora-ui/i18n/mod.ts";
import { type Card, CHAPTERS, TOPICS } from "./chapters.ts";
import { openPrefs } from "./firefox/host.ts";

export function Lobby({ nameOf }: { nameOf: (c: Card) => string }) {
  return (
    <>
      <div class="nf-doors">
        {CHAPTERS.map((c) => (
          <section key={c.id} class="nu-group nf-door">
            <h2><a href={`#${c.id}`}>{t(`settings.chapter.${c.id}.title`)}</a></h2>
            <p class="nu-hint">{t(`settings.chapter.${c.id}.hint`)}</p>
            <ul>
              {c.faces.map((id) => c.cards.find((k) => k.id === id)!).map((k) => (
                <li key={k.id}><a href={`#${k.id}`}><Icon src={TOPICS[k.topic]} />{nameOf(k)}</a></li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <p class="nf-foot">
        <a href="about:nora:drops">{t("settings.lobby.drops")}</a>
        <a href="about:preferences" onClick={(e) => { e.preventDefault(); openPrefs(); }}>{t("settings.find.inFirefox")}</a>
      </p>
    </>
  );
}
