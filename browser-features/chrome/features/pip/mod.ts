// SPDX-License-Identifier: MPL-2.0

/**
 * 動画の小窓(ピクチャーインピクチャー)。窓も、動きも、言葉も Firefox のもの(player.xhtml)。
 * その上に見た目を一枚重ねて、足すのは二つだけ:
 *   - 「閉じる」と「タブに戻す」に、押すと動画がどうなるかの一行
 *   - 止めて手を離したら、絵の上をあける。止めた所は、下の細い線と、そこで寝るねこが示す
 *
 * なぜ: docs/decisions/0027
 */

import css from "./ui/pip.css?inline";
import { knowsAppLanguage, t } from "../../lib/i18n.ts";
import { keepSubtitlesLow, restingLine } from "./ui/line.ts";

const PLAYER = "chrome://global/content/pictureinpicture/player.xhtml";
/** 切ると、次に開く小窓から Firefox のまま */
const PREF = "noraneko.pip.enabled";
/** 新しいタブのねこと同じ一匹。あちらで消した人には、こちらでも出ない */
const CAT = "noraneko.newtab.cat";

function dress(player: any): void {
  const doc = player.document;
  const sheet = new player.CSSStyleSheet();
  sheet.replaceSync(css);
  doc.adoptedStyleSheets.push(sheet);

  keepSubtitlesLow(player);

  // Firefox の札の下に足す。言葉の無い言語では、英語が混ざるより、Firefox の札だけのほうがよい
  if (knowsAppLanguage()) {
    for (const [id, key] of [["close", "pip.close"], ["unpip", "pip.unpip"]]) {
      const button = doc.getElementById(id);
      button?.setAttribute("nora-more", t(key));
      button?.setAttribute("aria-description", t(key));
    }
  }
  restingLine(player, Services.prefs.getBoolPref(CAT, true));
}

export function init(): void {
  // 小窓は、もとの動画がある窓から開く。よその窓のぶんは、その窓が着せる
  const watcher = {
    observe(player: any, topic: string) {
      if (topic !== "domwindowopened") return;
      player.addEventListener(
        "DOMContentLoaded",
        () => {
          if (player.location.href !== PLAYER || player.opener !== window) return;
          if (!Services.prefs.getBoolPref(PREF, true)) return;
          try {
            dress(player);
          } catch (e) {
            console.error("[noraneko-pip]", e);
          }
        },
        { once: true },
      );
    },
  };
  Services.ww.registerNotification(watcher as any);
  window.addEventListener("unload", () => Services.ww.unregisterNotification(watcher as any), { once: true });
}

export function _metadata() {
  return { moduleName: "pip", dependencies: [], softDependencies: [] };
}
