// SPDX-License-Identifier: MPL-2.0
// About の形(名札)。色と文字組みと部品は nora-ui(docs/decisions/0009)。ページの色は藤。左揃え。

export const css = `
html, body { height: 100%; }
.nu-page { max-width: 44rem; padding: 2rem 1.6rem 1.6rem; }
.ab-tag { display: flex; gap: 1.4rem; align-items: flex-start; background: var(--card); border-radius: var(--r-out);
  padding: 1.2rem 1.4rem; margin-bottom: 1.6rem; }
.ab-tag img { flex: none; object-fit: contain; }
.ab-facts { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 0.45rem 1.2rem; margin: 0; flex: 1; }
.ab-facts dt { color: var(--muted); font-size: 0.9rem; }
.ab-facts dd { margin: 0; display: flex; gap: 0.8rem; align-items: baseline; flex-wrap: wrap; }
.ab-version { font-size: 1.25rem; font-weight: var(--bold); letter-spacing: 0; font-variant-numeric: tabular-nums; }
.ab-status { min-height: 2.6rem; display: flex; align-items: center; padding: 0.3rem 0 0.4rem; }
.ab-update { display: flex; gap: 0.9rem; align-items: center; flex-wrap: wrap; }
.ab-links { display: flex; gap: 1.2rem; flex-wrap: wrap; margin: 0 0 1.6rem; }
.ab-links.small { font-size: 0.88rem; margin: 0.4rem 0; }
.ab-foot { color: var(--muted); font-size: 0.86rem; }
.ab-distro { margin: 0 0 0.3rem; font-weight: var(--bold); }
.ab-trademark { margin: 0.6rem 0 0; font-size: 0.8rem; }
@media (max-width: 30rem) { .ab-tag { flex-direction: column; } }
`;

export function mountStyles(): void {
  if (document.getElementById("nora-about-css")) return;
  const el = document.createElement("style");
  el.id = "nora-about-css";
  el.textContent = css;
  document.head.appendChild(el);
}
