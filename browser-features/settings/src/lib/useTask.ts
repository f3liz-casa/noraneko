// SPDX-License-Identifier: MPL-2.0
// 「押したら走って、終わったら一言」の形。走っている間は busy、結果か error を msg に。
// 転んだ理由は module から来た字(いまは日本語だけ)なので、画面の言葉の一文で包む(fail)

import { useState } from "preact/hooks";

export function useTask(onDone?: () => void, fail?: (reason: string) => string) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [failed, setFailed] = useState(false);
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    setMsg("");
    setFailed(false);
    try {
      await fn();
      setMsg(ok);
    } catch (e) {
      const reason = String((e as Error)?.message ?? e);
      setMsg(fail ? fail(reason) : reason);
      setFailed(true);
    } finally {
      setBusy(false);
      onDone?.();
    }
  };
  return { busy, msg, failed, run, clear: () => setMsg("") };
}
