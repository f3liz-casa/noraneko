# spec — Drops の約束

drop を作る側([kit/](../kit/README.md)。registry が版で借りる)と、
入れる側(host: `browser-features/modules/modules/drops/`)と、見せる側(`browser-features/settings`)が、
同じものを読むための場所。決めた経緯は [docs/decisions/0005](../docs/decisions/0005-spec-in-one-place.md)。

| ファイル | 中身 | 読みかた |
|---|---|---|
| `drops.json` | 名前・uuid・版の形、resource:// の別名の規則、例 | `deno task spec:gen` が TS と Ruby を書く |
| `types.ts` | manifest、inspect、棚、入れたもの、起動の結果の型 | `import type` で直接 |
| `spec_test.ts` | `drops.json` の例を TS の生成物で確かめる | `deno task test:spec` |

生成物(手で直さない):

- `browser-features/modules/modules/drops/spec.sys.mts`
- `kit/webext-actors/_shared/spec.gen.ts`
- `browser-features/webext-actors/_shared/spec.gen.ts`(内蔵の actor。段階 5 で kit に合流)
- `kit/lib/drops_spec.rb`(Ruby の側の試験は `tools/test/drops_spec_test.rb`)

版は `drops.json` の `"spec"`。足すのは minor、変える(今まで通っていたものを通さなくする)のは major。
