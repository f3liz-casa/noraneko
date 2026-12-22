# kit — drop を作る道具

drop(xpi と manifest.json)を作る道具の、ただ一つの元。registry(f3liz-casa/noraneko-registry)は
これを **版で借りる**: registry の `kit.lock` が noraneko の commit を一つ指し、`scripts/kit.rb pull`
がその commit の [vendor.json](vendor.json) の地図どおりに写す。CI は `scripts/kit.rb check` で、
写しがその commit と同じかを確かめる。build そのものは今までどおり registry の中だけで閉じる
(build の途中で外の repo を読まない)。決めた経緯は
[docs/decisions/0006](../docs/decisions/0006-kit-in-one-place.md)。

| path | 何か | registry での置き場 |
|---|---|---|
| `webext-actors/` | build.ts、`_shared/`(defineActor など)、tsdown の設定、package.json と package-lock.json(版の固定)、tsubakic | `tooling/webext-actors/` |
| `build-drop.rb` | `_dist` の actor を xpi と manifest.json に(reproducible、minify 禁止、source 同梱) | `scripts/build-drop.rb` |
| `lib/drops_spec.rb` | 名前と別名の規則(`spec/drops.json` から生成。手で直さない) | `scripts/lib/drops_spec.rb` |

`webext-actors/_shared/spec.gen.ts` と `lib/drops_spec.rb` は `npm run spec:gen` が書く。

## 直すとき

1. ここを直して PR にする(merge されると commit が決まる)。
2. registry で `ruby scripts/kit.rb pull <commit>` を回し、出た差分を PR にする。
   道具が変わると registry の CI は全部の drop を組み直して確かめる。

殻(Tsubaki の drop の std-actor)と、その試験(registry の `tooling/webext-actors/test/`)は
registry のもの。ABI(`abi/v1.json`)も、まだ registry にある(0006 を見て)。
