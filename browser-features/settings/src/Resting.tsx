// SPDX-License-Identifier: MPL-2.0
// 猫が寝ているとき(トラブルシューティングモード)だけの一言。訊きに来た人にだけ、ここで言う。

import { t } from "@nora/shared/nora-ui/i18n/mod.ts";
import { resting } from "./lib/privileged.ts";

export const Resting = () => (resting ? <p class="nu-msg" data-resting>{t("resting")}</p> : null);
