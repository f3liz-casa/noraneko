# 0006. drop を作る道具(kit)を noraneko の kit/ に一つ置き、registry は版で借りる

- 状態: 提案
- 日付: 2026-12-21

## いまの様子

drop を作る道具が二つに分かれて育っていた。

- registry の `tooling/webext-actors/`(build.ts 1050 行)と `scripts/build-drop.rb`(311 行)。
  `tooling/VENDORED.md` に「noraneko の 92762a0 から vendor した」とあるが、そのあと registry の
  側で deps、wasm、Tsubaki の ops、殻の lib 化が足された。
- noraneko の `browser-features/webext-actors/`(508 行)と `tools/scripts/build-drop.rb`(167 行)。
  こちらは内蔵の actor(about-preferences、newtab、settings-bridge)を組むためのもので、
  `defineActor` の口も違う(registry は `call` が Promise を返し、`eval` / `load` が無い)。

どちらが「元」かは VENDORED.md の文だけが言っていて、写しを上げる手順も手だった。

## 決めたこと(提案)

- drop を作る道具の元は noraneko の `kit/`。中身は registry で育ったほう(いま実際に drop を作っているもの)。
  - `kit/webext-actors/`(registry の `tooling/webext-actors/` から、registry の試験を除いたもの)
  - `kit/build-drop.rb`
  - `kit/lib/drops_spec.rb`(段階 3 の `tools/lib/drops_spec.rb` をここへ。生成物)
  - `kit/vendor.json`: どれを registry のどこへ写すかの地図。地図も kit が持つ。
- 別名の規則と名前の形は、kit の中でも spec の生成物から読む(build.ts の `depAlias`、
  build-drop.rb の `res_alias` と uuid / 名前の照合)。
- registry は `kit.lock`(repo と commit)で noraneko の版を一つ指し、`scripts/kit.rb pull` で写す。
  CI(verify-and-sign)は `scripts/kit.rb check` で、写しがその commit と同じかを毎回確かめる。
  build は今までどおり registry の中だけで閉じる。外の repo を読むのは check だけ。

### まだしないこと

- 内蔵の actor の build(`browser-features/webext-actors/`)と `tools/scripts/build-drop.rb` は、
  段階 5(内蔵の機能を drop と同じ道に)で kit に合流させる。`defineActor` の二つの口
  (同期の `eval` / `load` と、Promise の `call`)をどちらに揃えるかは、そのとき決める。
- ABI(`abi/v1.json`)は registry に残す。誰が許可を守るか(殻だけ / host も / 全部 host)が
  まだ決まっていないので、置き場もそれに合わせて決める。殻だけなら、殻と一緒に registry のもの。
- registry の `scripts/lap.js` にある別名の規則の写しは、registry だけの道具なので、今回は残す。

## 選ばなかった道

- registry の CI が build のたびに noraneko を checkout する: build が外の repo に左右され、
  判を押す前の bytes が noraneko の都合で変わりうる。写しを commit して、check で照らすほうにした。
- git submodule: registry の手元の輪(scripts/dev.rb)と CI の両方に一手増える。写す file は十数枚。
- noraneko の古いほう(内蔵の actor の build)を元にする: いま drop を作っているのは registry のほう。

## こうなる

- 道具を直す場所は noraneko の `kit/` だけ。registry で直接直すと CI の check が赤くなる。
- registry に道具を届けるのは「commit を上げる PR」になり、差分は `kit.rb pull` が書く。
- noraneko の側では kit を組む試験がまだ無い(@types/gecko が jsr から降りてこず、型の検査も
  registry と同じく build に任せている)。kit が壊れたかどうかは、registry の PR の CI が見る。
