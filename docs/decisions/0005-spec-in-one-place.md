# 0005. Drops の約束(spec)を noraneko の中の一か所に置く

- 状態: 提案
- 日付: 2026-12-21

## いまの様子

Drops の約束が、読む場所ごとに写されていた。

- 名前と uuid と版の形(正規表現)は `modules/drops/registry.sys.mts` に。
- resource:// の別名の規則(`noraneko-drop-<uuid>-<版>`、`noraneko-dep-<uuid>-<版>`)は、
  入れる側の `storage.sys.mts`、作る側の `webext-actors/build.ts` と `tools/scripts/build-drop.rb` に、
  それぞれ手で書いてあった。三つは「同じ規則」とコメントで言い合っているだけだった。
- manifest や inspect の型は、入れる側(`modules/drops/`)と見せる側(`settings/src/lib/privileged.ts`)に
  二つあった。見せる側の写しは古く、`DropManifest` に entries / icon / shots が無く、`DropInspection` に
  icon が無かった。そのせいで settings は型の上では `d.icon` を読めないまま icon を出していた
  (`deno check` で 4 件の誤り。今回これで消えた)。

## 決めたこと(提案)

- 約束は `spec/` に置く(noraneko の中。本人が 2026-12-21 に選んだ)。
  - `spec/drops.json`: 名前・uuid・版の形と、別名の規則。版(`"spec": "1.0"`)と、両方の言語で
    同じ答えになるかを見る例(`examples`)を持つ。
  - `spec/types.ts`: manifest、inspect、棚、入れたもの、起動の結果の型。TS のまま置き、
    入れる側と見せる側が `import type` で読む。写しは持たない。
- 規則は手で写さず、`deno task spec:gen`(tools/scripts/gen-spec.rb)が生成する。
  - `browser-features/modules/modules/drops/spec.sys.mts`(入れる側。resource://noraneko/modules/drops/spec.sys.mjs)
  - `browser-features/webext-actors/_shared/spec.gen.ts`(作る側、build.ts)
  - `tools/lib/drops_spec.rb`(作る側、build-drop.rb)
- 試験: `deno task test:spec`(TS の二つ)と `tools/test/drops_spec_test.rb`(Ruby と、生成物が古くないか)。
  どちらも同じ `examples` を読むので、二つの言語の写しが同じ答えを出すことが分かる。
- 今までの import の口(`registry.sys.mjs` の `UUID_RE`、`storage.sys.mjs` の `InstalledDrop` など)は残し、
  spec から読み直して export し直す。呼ぶ側は変えない。

### まだしないこと

- ABI(`abi/v1.json`)は registry に残す。registry の側で今も手が入っているので、動かすと二か所で
  ずれる。kit を一か所にする段階 4 で、kit と一緒に動かす。
- registry の写し(`scripts/build-drop.rb`、`tooling/webext-actors/build.ts`、`scripts/lap.js` の
  別名の規則)も段階 4 まで残す。registry が kit を noraneko から借りるようになったら消える。
- 型を JSON Schema にはしない。いま読むのは TS だけで、Ruby が要るのは規則だけだから。
  registry の Ruby が manifest を確かめたくなったら、そのとき types.ts から schema を書く。

## 選ばなかった道

- 独立した repo: 版を合わせる手間が一つ増える。まだ読む側が noraneko と registry の二つしかない。
- registry の中: 入れる側(noraneko)が、配る側の repo を毎回見に行くことになる。

## こうなる

- 規則を変えるときは `spec/drops.json` を直して `deno task spec:gen` を回す。三か所が同時に変わる。
- 見せる側と入れる側の型がずれたら、`deno check` がその場で言う。
- `test:tools` と `test:spec` は、まだ CI では回っていない(手元で回す)。CI に入れるのは別の段で。
