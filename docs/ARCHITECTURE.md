# Noraneko Architecture

A high-level map of the Noraneko browser, as the tree stands (checked 2026-12-19).

## What is Noraneko?

Noraneko is a Firefox-based browser (testbed for Floorp 12). It runs on
[noraneko-runtime](https://github.com/f3liz-casa/noraneko-runtime), a branded
Firefox with a few overlays, and adds its own code on top of the prebuilt binary
(no Gecko compile here). Most user-facing features now arrive as **drops** from
[noraneko-registry](https://github.com/f3liz-casa/noraneko-registry); this repo is
the host that receives them, plus the parts that still live in the browser itself.

## Three repositories

```
noraneko-registry   drops, std (the shell drops run in), abi/v1.json, the ledger, CI that signs
        │  (built with a copy of noraneko's drop tooling, see "Known drift")
        ▼
noraneko            the host: installs drops, the settings page, built-in actors,
        │           the tabbrowser port, the build tools
        ▼
noraneko-runtime    Firefox + overlays + branding, built by bsys6 / Woodpecker,
                    served from dl.f3liz.casa
```

Arrows mean "builds on". One arrow still points the other way today: the
runtime's `UpdateService.sys.mjs` overlay imports
`resource://noraneko/modules/NoranekoConstants.sys.mjs` from this repo.

## Architecture Diagram

```
┌──────────────────────────────────────────────────────────────────────────┐
│                              Noraneko Browser                            │
├──────────────────────────────────────────────────────────────────────────┤
│  browser-features/                                                       │
│  ┌──────────────┐ ┌──────────────────┐ ┌──────────────┐ ┌─────────────┐ │
│  │ chrome/      │ │ modules/         │ │ settings/    │ │ webext-     │ │
│  │ tabbrowser   │ │ Drops host,      │ │ about:nora:  │ │ actors/     │ │
│  │ (gBrowser    │ │ NoraActors,      │ │ settings     │ │ built-in    │ │
│  │  port)       │ │ DropBus, sigstore│ │ (drops shelf)│ │ actors      │ │
│  └──────┬───────┘ └────────┬─────────┘ └──────────────┘ └─────────────┘ │
│         │                  │        pages-newtab/, pages-aboutDialog/,  │
│         │                  │        skin/, shared/                      │
│  ┌──────▼──────────────────▼────────────────────────────────────────┐   │
│  │ bridge/   startup/ (earliest code) · loader-features/ ·          │   │
│  │           loader-modules/ (builds modules/ into resource://)     │   │
│  └──────────────────────────────────────────────────────────────────┘   │
│                                                                          │
│  drops (from noraneko-registry), each a hidden xpi + JSWindowActor,      │
│  run by the std shell and logged to DropBus                              │
├──────────────────────────────────────────────────────────────────────────┤
│              noraneko-runtime (or stock Firefox for dev)                 │
└──────────────────────────────────────────────────────────────────────────┘
```

## Directory Structure

```
noraneko/
├── browser-features/
│   ├── chrome/                # chrome:// code: features/tabbrowser (gBrowser port), site-accounts
│   ├── modules/               # resource://noraneko/ system modules
│   │   ├── actors/            # JSActors (NR*Parent/Child) used by BrowserGlue
│   │   ├── modules/           # Drops host (Drops.sys.mts + drops/), NoraActors,
│   │   │                      # DropBus, DropLinks, BrowserGlue, NoranekoStartup,
│   │   │                      # NoranekoConstants, pwa/, sigstore/
│   │   └── test/              # sigstore fixtures
│   ├── settings/              # about:nora:settings (shelf, inspect, install)
│   ├── webext-actors/         # built-in actors (newtab, settings-bridge,
│   │                          # about-preferences) and build.ts for xpi + actor
│   ├── pages-newtab/          # new tab page
│   ├── pages-aboutDialog/     # replaces aboutDialog.xhtml
│   ├── shared/                # code shared between chrome and modules
│   └── skin/                  # fluerial / lepton / noraneko themes
├── bridge/
│   ├── startup/               # earliest code at browser startup
│   ├── loader-features/       # feature loader (ModuleEventBus)
│   └── loader-modules/        # builds browser-features/modules (via link-modules/)
├── native/macos-app-menu/     # Swift dylib, loaded through ctypes
├── libs/                      # @types/gecko, preact-xul, solid-xul (legacy), vite plugins
├── tools/                     # build system (Ruby)
│   ├── feles-build.rb         # entry: dev / stage / build
│   ├── launcher.rb            # the two-button launcher page
│   ├── lib/                   # build steps (defines, initializer, omni, injector, …)
│   ├── patches/               # runtime patches applied by patcher.rb (empty today)
│   ├── scripts/               # build-drop.rb, check-tabbrowser-methods.rb
│   └── test/                  # minitest for the tools
├── workflows/                 # GitHub Actions written in TS (gaji) → .github/workflows
├── generated/                 # gaji's generated action types
├── i18n/ static/              # strings and Gecko-side static files
├── docs/                      # this folder; decisions/ holds ADRs
├── package.json               # npm workspaces and scripts (`npm run …`)
├── package-lock.json          # every npm package, pinned
└── mise.toml                  # pinned node and ruby
```

## Drops (the host side)

A drop is a feature delivered as code: a hidden xpi (manifest.json only) plus a
JSWindowActor, the same shape Firefox uses for its own about:newtab.

1. The registry's CI builds a drop, signs it (sigstore), and puts it on
   `dl.f3liz.casa/drop/<uuid>/`.
2. In about:nora:settings the person enters a uuid or picks from the shelf.
   Noraneko first **inspects** it (`drops/inspect`: download, verify, read; nothing runs).
3. The person presses install: `drops/install` loads it as a temporary add-on and
   registers its actor (`NoraActors`).
4. On every start `drops/startup` reinstalls what was installed.
5. The shell (`std-actor`, from the registry) runs the drop's logic, draws its
   view, carries out effects, and refuses what the drop did not declare. Each
   effect is written as one line to `DropBus`.

What a drop may do is the table in the registry's `abi/v1.json`.

## Component Responsibilities

### browser-features/chrome
chrome:// code, bundled by Vite. Today it is mainly `features/tabbrowser`, a
re-implementation of Firefox's gBrowser (`TabbrowserCompat`). It is reconciled
member by member against upstream tags with `npm run upstream-diff`; see
`features/tabbrowser/HANDOFF.md`. `features/site-accounts` adds account switching
between containers to the urlbar (docs/decisions/0010).
Output: `chrome://noraneko/content/`.

### browser-features/modules
System modules and JSActors, compiled by `bridge/loader-modules` (which links
this folder in as `link-modules/`). Output: `resource://noraneko/`.
Holds the Drops host described above.

### browser-features/settings
The settings page, `chrome://noraneko-settings/`, shown as about:nora:settings.
It keeps a copy of the Drops types in `src/lib/privileged.ts`.

### browser-features/webext-actors
Built-in features in the same xpi + JSWindowActor shape as drops. One file per
actor (`<name>/actor.ts`); `build.ts` generates the rest. They replaced the older
BrowserGlue JSActors, which are gone (docs/decisions/0007). See its README.

### bridge/
`startup/` runs first at browser startup; `loader-features/` loads chrome
features through the ModuleEventBus; `loader-modules/` builds the system modules.

### tools/
The Ruby build. It unpacks the runtime's omni.ja, mounts the built features,
patches `chrome.manifest`, and starts the browser. See [BUILD_SYSTEM.md](./BUILD_SYSTEM.md)
and [DEV.md](./DEV.md).

## Module Communication

Chrome features are defined with `registerModule()` / `module()`
(`browser-features/chrome/lib/core/module_factory.ts`). A module declares `name`,
`deps` / `softDeps`, `events`, and `init(ctx)` / `cleanup(ctx)`. Cross-module
calls go through the ModuleEventBus (`lib/core/module-event-bus.ts`): a module
reaches another's events only after declaring it as a (soft) dependency, so
modules never import one another directly. Passing `import.meta` to
`registerModule()` enables Vite HMR.

## Chrome URLs

From `tools/lib/injector.rb`:

| URL | Source |
|-----|--------|
| `chrome://noraneko/content/` | `browser-features/chrome/_dist` |
| `chrome://noraneko-startup/content/` | `bridge/startup/_dist` |
| `chrome://noraneko-newtab/content/` | `browser-features/pages-newtab/_dist` |
| `chrome://noraneko-settings/content/` | `browser-features/settings/_dist` |
| `chrome://noraneko-pages-aboutdialog/content/` | `browser-features/pages-aboutDialog/_dist` (overrides aboutDialog.xhtml) |
| `resource://noraneko/` | `bridge/loader-modules/_dist` (from `browser-features/modules`) |
| `resource://noraneko-builtin/` | `browser-features/webext-actors/_dist` |
| `chrome://noraneko/skin/` | `browser-features/skin` |

## Runtime Integration

| Aspect | Development | Production |
|--------|-------------|------------|
| Binary | runtime from `dl.f3liz.casa` (or stock Firefox with `NORANEKO_STOCK_FIREFOX=1`) | built via mach in noraneko-runtime |
| Assets | mounted from source, Vite HMR | copied into the package |
| Minification | no | no (on purpose, for debugging) |

## Known drift

These are the places where copies of the same thing disagree today. The plan to
remove them is [ADR 0002](./decisions/0002-drops-as-the-contract.md).

- The resource alias rule for drops is written in four places
  (`drops/storage.sys.mts`, `tools/scripts/build-drop.rb`,
  `webext-actors/build.ts`, and the registry's `scripts/build-drop.rb`).
- The registry builds drops with its own copy of this repo's tooling
  (`tooling/`), which has grown apart (its `build.ts` is about twice as long and
  reads the ABI; ours does not).
- The Gecko versions (runtime, stock Firefox for dev, tabbrowser reconciliation)
  are written in one file, `gecko.lock`, but they are still apart from each other.
  `npm run check:gecko` says by how much.

## Further Reading

- [DEV.md](./DEV.md) — getting a dev browser running
- [BUILD_SYSTEM.md](./BUILD_SYSTEM.md) — build system details
- [SHARED_CODE_STRUCTURE.md](./SHARED_CODE_STRUCTURE.md) — shared code organization
- [decisions/](./decisions/) — architecture decision records
- [webext-actors/README.md](../browser-features/webext-actors/README.md) — actors
