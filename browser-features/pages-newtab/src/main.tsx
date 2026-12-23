// SPDX-License-Identifier: MPL-2.0
import { render } from "preact";
import { mountUi } from "@nora/shared/nora-ui/tokens.ts";
import { applyLang } from "@nora/shared/nora-ui/i18n/mod.ts";
import { NewTab } from "./NewTab.tsx";
import { mountStyles } from "./styles.ts";

const root = document.getElementById("root");
if (root) {
  mountUi("newtab");
  applyLang();
  mountStyles();
  render(<NewTab />, root);
}
