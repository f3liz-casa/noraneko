// SPDX-License-Identifier: MPL-2.0
// drop を配ってくれる所(registry)の一覧と、足す口。既定は f3liz。iOS の代替ストアと同じ絵。
//
// 一覧は誰にでも見せる(どこから来ているかは、入れる人が知っていていいこと)。
// 足す口は、base URL と署名する workflow の URL を書く ── 作る人の言葉なので「裏」に。

import { useState } from "preact/hooks";
import { drops } from "../lib/api.ts";
import { t } from "@nora/shared/nora-ui/i18n/mod.ts";

const DEFAULT_ISSUER = "https://token.actions.githubusercontent.com";
const DEFAULT_NAME = "f3liz";

const value = (e: Event) => (e.currentTarget as HTMLInputElement).value.trim();
const host = (u: string) => {
  try {
    return new URL(u).host;
  } catch {
    return u;
  }
};

export function Registries({ ura, onChange }: { ura: boolean; onChange: () => void }) {
  const [name, setName] = useState("");
  const [base, setBase] = useState("");
  const [identity, setIdentity] = useState("");
  const [err, setErr] = useState("");
  const list = drops ? drops.listRegistries() : [];

  const add = () => {
    if (!drops) return;
    try {
      drops.addRegistry({ name, base, identity, issuer: DEFAULT_ISSUER });
      setName("");
      setBase("");
      setIdentity("");
      setErr("");
      onChange();
    } catch (e) {
      setErr(t("drops.msg.failed", { reason: String((e as Error)?.message ?? e) }));
    }
  };

  return (
    <>
      <ul class="reg-list">
        {list.map((r) => (
          <li key={r.name} class="reg-row">
            <span class="reg-text">
              <span class="reg-name">{r.name}</span>
              <span class="nu-desc">
                {host(r.base)}
                {r.name === DEFAULT_NAME && <> · {t("drops.registries.default")}</>}
              </span>
              <code class="nu-key">{r.base} · {t("drops.registries.signer")}: {r.identity}</code>
            </span>
            {ura && r.name !== DEFAULT_NAME && (
              <button class="nu-btn quiet" onClick={() => { drops?.removeRegistry(r.name); onChange(); }}>{t("drops.registries.drop")}</button>
            )}
          </li>
        ))}
      </ul>
      {ura && (
        <div class="nu-ura-only reg-add">
          <h2 class="drops-sub">{t("drops.registries.addTitle")}</h2>
          <p class="nu-desc">{t("drops.registries.addHint")}</p>
          <div class="reg-form">
            <input placeholder={t("drops.registries.name")} value={name} onInput={(e) => setName(value(e))} />
            <input placeholder={t("drops.registries.base")} value={base} onInput={(e) => setBase(value(e))} />
            <input placeholder={t("drops.registries.identity")} value={identity} onInput={(e) => setIdentity(value(e))} />
            <div class="drop-actions">
              <button class="nu-btn" disabled={!drops || !name || !base || !identity} onClick={add}>{t("drops.registries.add")}</button>
            </div>
            {err && <p class="nu-caution">{err}</p>}
          </div>
        </div>
      )}
    </>
  );
}
