# 0015. chrome の機能の入口は一つ。使われない土台は置かない

- 状態: 提案(chrome の土台は片づけた。本人が三つ消すと決めた)
- 日付: 2026-12-23

## いまの様子

文書は「機能は `registerModule()` で登録し、ModuleEventBus で話す」と教えていた。使っている機能は一つも無かった。
本当の道は、`features/*/mod.ts` の `init()` を loader が窓ごとに一度呼ぶ、それだけ。
新しく書く人は、先に、動いていないほうの道を覚えることになっていた。

## 決めたこと

- 入口は `mod.ts` の `init()`(早く動きたいときは `initBeforeSessionStoreInit()`)だけ。登録も、出来事の通り道も持たない。
- `ops/` は純粋、`io/` が Gecko に触り、`ui/` が描く。
- ほかの機能から読んでよいのは、タブの鏡(`tabbrowser/state`)だけ。
- この決まりを `chrome/tests/shape_test.ts` で見張る。
- `chrome/lib/core`、`chrome/lib/ui`、`chrome/lib/mod.ts`、`chrome/utils` を消した。消す前と後で、`core.js` は 1 byte も違わない。

## 本人が決めたこと(2026-12-23)

- 消した: `skin/lepton`、`shared/custom-shortcut-key`(いまは要らない)、`libs/solid-xul`。
- `modules/pwa` は消して、作り直した([0016](0016-web-apps-on-firefox.md))。

## まだ残っているもの

使っている所を見つけられなかったが、訊いていないもの。

| もの | 大きさ | 見たこと |
|---|---|---|
| `skin/fluerial` | 約 10 file | Lepton と同じく、読み込む所が無い |
| `libs/vite-oxc-decorator-stage-3` | 約 15,500 行 | vite の設定が読み込むだけで、plugin には入れていない |
| `bridge/startup` | 数行 | 無い file(`skin/newtab.script.js`)を読みに行くだけ |
| `tabbrowser/gecko-compat` | 約 8,000 行 | [0013](0013-tabs-stay-firefoxs.md) のとおり、一つか二つの版を待つ |
