# 0007. 内蔵の actor を drop と同じ道具で組み、同じ道で入れる

- 状態: 提案
- 日付: 2026-12-21

## いまの様子

- 内蔵の actor(about-preferences、newtab、settings-bridge)は、`browser-features/webext-actors/` の
  古い build.ts(508 行)で組まれていた。drop を組む kit(0006)とは別の写しで、`_shared/` も別にあった。
- 試しの drop を作る `tools/scripts/build-drop.rb` も、kit/build-drop.rb とは別の古い写しだった。
- 内蔵の actor は pref(`noraneko.webext-actors.<名前>.enabled`、既定は off)で一つずつ opt-in で、
  off のときは BrowserGlue の古い JSActor が同じ役をする。道が二本(drop が同じ名前を置き換えると三本)。

## 決めたこと(提案)

- 内蔵の actor は registry に載せない(本人が 2026-12-21 に選んだ)。本体と一緒に配り、本体と同じ周期で変わる。
- 組むのは kit。`browser-features/webext-actors/build.ts` は、kit とここの `<name>/actor.ts` を `_stage/` に
  並べて kit の build.ts を走らせ、`_dist/` を戻すだけにする(registry の scripts/build.rb と同じ並べかた)。
  drop.json を置かないので、kit は内蔵として組む(resource://noraneko-builtin/、builtins.json、jar.mn)。
- kit は、内蔵のときに限って ABI の表(abi.json)が無くても組む。許すものの行は空、actor.json の abi は null。
- `_shared/` と `tsconfig.json` は kit への symlink にする(写しを持たず、編集で型は引ける)。
- `deno task drop:build` は kit/build-drop.rb に置き場を渡すだけにする。

## 選ばなかった道

- 内蔵の actor を registry にも載せる: 判と台帳の仕事が増える割に、本体と別に更新したい理由がまだ無い。
- 内蔵の actor を xpi にして omni に入れ、drop と同じ install(profile に置く)で入れる: 入れたあとの
  登録(NoraActors)はもう同じ道で、残る違いは「どこから読むか」だけ。profile に写す手間と、
  本体を上げたときの入れ替えの手間が増える。

## こうなる

- 組んだ結果は前と同じ: 三つの actor の parent / child / actor.mjs / manifest は 1 バイトも違わない。
  違うのは actor.json に kit の鍵(`webFrame: false`、`abi: null`、`permissions: []`、`sandbox: null`)が
  増えることと、settings-bridge の content.js の中の `//#region` の path の注記(stage が一段深い)だけ。
- `_stage/` に kit の写しと node_modules が置かれる(.gitignore 済み、root の deno.json も見ない)。
- 二本目の道(BrowserGlue の古い JSActor)は、まず既定を新しい道に切り替える(pref の既定を on。
  false にすると古い JSActor に戻る)。手元と CI の profile も pref を書かずに、製品と同じ既定で走る。
  実機で newtab・設定・about:preferences を確かめてから、古い JSActor と pref を一つずつ消す。

## そのあと

- 2026-12-23: 本人が 162.0.1 で三つの画面を確かめた(noraneko #223)。古い JSActor を一つずつ消す。
  まず NRAboutNewTab(新しいタブのデータ)。newtab の pref は残るが、off にしたときに戻る先はもう無い
  (新しいタブのデータが止まるだけ)。三つ目を消すときに、pref の仕組みごと外す。
- 次に NRAboutPreferences と、それが読み込んでいた bridge/startup の about-preferences.js
  (「Nora Settings Link」の仮の行を足していたもの)。
- 最後に NRSettings と、BrowserGlue.sys.mts(古い JSActor を登録するだけの file)と、二者択一の pref の仕組み:
  kit の builtins.json の `pref`、NoranekoStartup の読み分け、設定ページの Actors の欄。
  built-in は builtins.json にあるものが全部入る。drop が同じ名前を先に登録していたら、drop が優先(前と同じ)。
