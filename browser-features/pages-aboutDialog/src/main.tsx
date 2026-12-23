// SPDX-License-Identifier: MPL-2.0
import { render } from "preact";
import { mountUi } from "@nora/shared/nora-ui/tokens.ts";
import { applyLang } from "@nora/shared/nora-ui/i18n/mod.ts";
import { AboutDialog } from "./AboutDialog.tsx";
import { mountStyles } from "./styles.ts";

const root = document.getElementById("root");
if (root) {
  mountUi("about");
  applyLang();
  mountStyles();
  render(<AboutDialog />, root);
}
