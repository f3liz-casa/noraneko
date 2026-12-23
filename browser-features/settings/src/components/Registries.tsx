// SPDX-License-Identifier: MPL-2.0
// drop を配る registry の一覧と、足す口。既定は f3liz。iOS の代替ストアと同じ絵

import { useState } from "preact/hooks";
import { dropsApi } from "../lib/privileged.ts";
import { t } from "@nora/shared/nora-ui/i18n/mod.ts";

const DEFAULT_ISSUER = "https://token.actions.githubusercontent.com";
const DEFAULT_NAME = "f3liz";

const value = (e: Event) => (e.currentTarget as HTMLInputElement).value.trim();

export function Registries({ onChange }: { onChange: () => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [base, setBase] = useState("");
  const [identity, setIdentity] = useState("");
  const [err, setErr] = useState("");
  const list = dropsApi ? dropsApi.listRegistries() : [];

  const add = () => {
    if (!dropsApi) return;
    try {
      dropsApi.addRegistry({ name, base, identity, issuer: DEFAULT_ISSUER });
      setName("");
      setBase("");
      setIdentity("");
      setErr("");
      onChange();
    } catch (e) {
      setErr(String((e as Error)?.message ?? e));
    }
  };

  return (
    <details class="fold" open={open} onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}>
      <summary>{t("drops.registries.summary", { n: list.length, name: DEFAULT_NAME })}</summary>
      {list.map((r) => (
        <div key={r.name} class="row">
          <span class="text">
            <span class="label">{r.name}</span>
            <code class="code">{r.base}</code>
            <code class="code">{t("drops.copy.attest")}: {r.identity}</code>
          </span>
          {r.name !== DEFAULT_NAME && (
            <button class="quiet" onClick={() => { dropsApi?.removeRegistry(r.name); onChange(); }}>{t("drops.registries.drop")}</button>
          )}
        </div>
      ))}
      <div class="form">
        <input placeholder={t("drops.registries.name")} value={name} onInput={(e) => setName(value(e))} />
        <input placeholder={t("drops.registries.base")} value={base} onInput={(e) => setBase(value(e))} />
        <input placeholder={t("drops.registries.identity")} value={identity} onInput={(e) => setIdentity(value(e))} />
        <div class="actions">
          <button disabled={!dropsApi || !name || !base || !identity} onClick={add}>{t("drops.registries.add")}</button>
          {err && <span class="msg">{err}</span>}
        </div>
      </div>
    </details>
  );
}
