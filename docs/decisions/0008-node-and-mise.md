# 0008. deno をやめて、Node と mise に揃える

- 状態: 提案
- 日付: 2026-12-22

## いまの様子

- JS の道具は deno 2.9.6 だった。各 package に deno.json(import map と task)があり、
  npm の package は deno が `nodeModulesDir: auto` で node_modules に並べていた。
  版は root の deno.lock と kit/webext-actors/deno.lock が決めていた。
- 一方で、束ねる道具(vite、tsdown、rolldown)はもともと Node のもので、package.json も半分ほどの package に
  あった。道具が二つの世界にまたがっていた(deno の import map と、package.json / tsconfig.json)。
- 本人が 2026-12-22 に「deno を消して、Node と mise に揃えて」と頼んだ。

## 決めたこと(提案)

- JS は Node だけで走らせる。版は mise.toml の `node = "24"`(下限は Node 22.18: .ts を型を剥がすだけで走らせられる版)。
  ruby はそのまま。deno は mise.toml からも CI からも消す。
- package の管理は npm workspaces。root の package.json が workspaces と scripts(`npm run …`)を持ち、
  package-lock.json が全部の版を一つに決める。各 package の deno.json は package.json(依存と build script)と
  tsconfig.json(型)に分けて移した。jsr の @std は `npm:@jsr/std__*`(.npmrc の @jsr registry)で引く。
- 命令は `deno task X a b` → `npm run X -- a b`。中身はそのまま(Ruby の tools/ を起こすだけ)。
  最初の build は node_modules が無ければ自分で `npm ci` を走らせる(clone して二つの命令で起きる、を保つ)。
- 版は deno.lock と同じに固めた。出来上がりを deno の build と比べて:
  - pages-aboutDialog、pages-newtab、settings、bridge/startup は 1 バイトも違わない。
  - chrome の core.js は、deno のとき preact-xul が二度入っていた(同じ file を二つの名前で引いていた)のが一度になった。
    vnode の hook を二度掛けていただけで、動きは同じ。
  - bridge/loader-modules は中身が同じで、`//#region` の path の注記と、それを含む chunk の名前の hash だけが違う。
  - 内蔵の actor は kit の package-lock.json の版で組むようになった(drop と同じ版。birpc 4.0.0 → 4.2.0)。
    deno のときは、内蔵だけ root の node_modules の版を拾っていた。
- kit/webext-actors の依存は devDependencies に置く。tsdown は dependencies を「外のもの」として束ねずに残すので。
  bridge/startup と bridge/loader-modules も同じ。
- 型検査は `tsc`。chrome の `npm run check` は、deno のときと同じく main.ts と features/tabbrowser/mod.ts から
  辿れる範囲だけを見る(tsconfig.check.json)。deno の型検査が足していた lib が無くなったぶん、
  @types/gecko に esnext.collection を足し、classList の null を一か所だけ見るようにした(動きは同じ)。
- kit の build.ts は actor.ts を走らせて meta を読む。deno は JSX(.tsx)と dep の lib(名前で引く .ts)の中まで
  面倒を見たが、Node は見ないので、一度 rolldown で一枚の .mjs に束ねてから import する(registry の newtab-hello がそれ)。
- kit/webext-actors/_shared/defineActor.ts の「Deno で import する」という注記は、あえて直していない。
  この file は drop の source/ に同梱されるので、一字変えると registry の 13 の drop の bytes が変わり、
  中身は同じなのに判を押し直すことになる。次に defineActor.ts を本当に直すときに一緒に直す。
- 小さな TypeScript の道具(upstream-diff、spec の試験、sigstore の試験、update.xml)は Node の API に書き換えた。
  試験は `node --test`。

## 選ばなかった道

- pnpm や yarn: 入れるものが一つ増える。npm は Node に付いてくる。
- deno を残して、Node と両方で走るようにする: 二つの世界を保つ手間は、いまの困りごとそのもの。
- 版を新しくし直す: 移すのと上げるのを同時にすると、壊れたときにどちらのせいか分からない。上げるのは別の PR で。

## こうなる

- 入れる道具は node と ruby の二つ(`mise install`)。
- registry は kit を版で借りる(0006)。kit の deno.json と deno.lock が package.json と package-lock.json に
  変わるので、registry の build.rb も deno をやめて npm に移す(別の PR)。それまで registry は、この commit より前の kit を借りる。
- libs/vite-oxc-decorator-stage-3 は workspaces に入れない(どこからも使われておらず、自分の package-lock.json を持つ
  独立した package。vite の版の peer がずれていて、npm が木を組めなかった)。
