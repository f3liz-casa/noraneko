# Browser features

One directory per feature. The loader (`bridge/loader-features`) finds every
`./*/mod.ts` and runs it once per browser window.

```
features/
├── app-menu/       # the ☰ menu: a row to reopen the closed tab; "Tab groups" only when there are some (ADR 0026)
├── demo/           # plays a script with its own cursor and captions, driving the real UI
├── desk/           # gathers tabs by errand; the rest wait under "Later" (ADR 0014)
├── quiet/         # hides the "New" / "Beta" badges and the sign-in row in menus, and the bookmarks bar while it has nothing in it (ADR 0012, 0026)
├── same-answer/    # after the same answer on three sites, asks once, in a small popup, about the other sites too (ADR 0022)
├── settings-door/  # "Settings" in the menu opens about:nora:settings; can be turned off (ADR 0026)
├── site-accounts/  # switch between containers for the current site (ADR 0010)
├── trackpad/       # inertia for the tab strip, swipe back to the opening tab (ADR 0017)
├── web-apps/       # open a page as an app, on Firefox's taskbar tabs (ADR 0016)
└── tabbrowser/     # state/: a read-only mirror of Firefox's tabs (ADR 0013)
```

## Entry point

```typescript
export function init(): void { /* after SessionStore is ready */ }
export function initBeforeSessionStoreInit(): void { /* optional, earlier */ }
export function _metadata() {
  return { moduleName: "my-feature", dependencies: ["tabbrowser"], softDependencies: [] };
}
```

There is no registration call and no event bus. A changed feature needs a restart.

## Layers

Start with `mod.ts` alone. Split only when it helps:

- `ops/` — pure decisions. Never touches Gecko, so `node --test` can run it.
- `io/` — everything that reads or changes the browser.
- `ui/` — what is drawn, with its CSS.
- `state/` — signals, when something must be watched.
- `tests/` — `*_test.ts` for node, `headless/*.js` for the real browser.

A feature may import another only through `tabbrowser/state`. `../tests/shape_test.ts`
checks these rules (`npm run test:chrome`).
