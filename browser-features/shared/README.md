# Shared code

Code read by more than one part of Noraneko.

```
shared/
└── nora-ui/   # look, parts and words of the built-in pages; also the i18n core used by chrome (ADR 0009)
```

Import it as `@nora/shared/nora-ui/...`. The alias is written in
`browser-features/chrome/vite.config.ts` and `browser-features/chrome/tsconfig.json`.
Keep only what is really shared, and keep it free of side effects.
