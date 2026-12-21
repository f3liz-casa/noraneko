# 0002. Drops を noraneko 全体の契約にする

- 状態: 提案
- 日付: 2026-12-19

## いまの様子

Drops はすでに三つの repo にまたがる仕組みになっている。入れる側(host)は noraneko、
作る道具と殻(std-actor)と台帳と許可の表(abi/v1.json)は registry、その下に runtime。

同じ約束が、手で写されて育っている:

- xpi の resource 別名の規則が四か所にある(`drops/storage.sys.mts`、`tools/scripts/build-drop.rb`、
  `webext-actors/build.ts`、registry の `scripts/build-drop.rb`)。どれも「同じ規則」とコメントで約束しているだけ。
- `settings/src/lib/privileged.ts` が DropManifest などの型を写しで持つ。
- registry の `tooling/` は noraneko の道具の写しで、build.ts が約 2 倍に分かれ、ABI を読むのは写しの側だけ。
- runtime の UpdateService の overlay が noraneko の `NoranekoConstants` を import していて、依存の向きが逆。

## 決めたこと(提案)

Drops を「機能の配りかた」から、noraneko 全体の **契約** に格上げする。部品を五つに分け、持ち主を一人ずつにする。

| 部品 | 何か | 持ち主 |
|---|---|---|
| spec(契約) | ABI、manifest と actor.json の形、xpi の中の配置、別名の規則、版の書きかた | noraneko の `spec/`([0005](0005-spec-in-one-place.md)) |
| host | 見る・入れる・外す・起動時の入れ直し・記録 | noraneko |
| kit | build.ts、build-drop.rb、defineActor など。spec から型と照合を生成 | noraneko の `kit/`([0006](0006-kit-in-one-place.md)) |
| std | 殻と lib drop | registry |
| shelf | 配る側(CI、判、台帳、dl.f3liz.casa) | registry |

依存の向きは下から上への一方向にそろえる: runtime は誰も知らず、noraneko は runtime を版で知り、
registry は noraneko の kit を版で知る。

移す順は八段。どの段も PR 一つか二つで終わり、終わったときにブラウザも registry の CI も動く。

0. 地図を直す(この ADR の置き場と、docs の更新)
1. Gecko の錨を一つに([0003](0003-one-gecko-anchor.md))
2. runtime の同期 PR で noraneko を回す
3. spec を一か所に
4. kit を一つに
5. 内蔵の機能を drop と同じ道に
6. runtime の向きを直す(runtime.json を配る)
7. 移行コードを起動から外す(state.json に schema)

ネイティブ拡張(C・Rust・Swift・sara を一つの C の約束 nora_abi で)は N1〜N5 として並べて進める。

## まだ決めていないこと

この ADR を「決定」にする前に、持ち主が選ぶもの。決まったら一つずつ ADR を足す。

- noraneko の既定の枝(main / rftr-bridge)
- ~~spec と kit の置き場~~ → noraneko の中(2026-12-21、[0005](0005-spec-in-one-place.md))
- 許可を守る場所(殻だけ / 境界で要るものは host も / 全部 host)
- 入れた状態の置き場(pref の JSON / profile の state.json)
- 内蔵の drop を registry にも載せるか
- tabbrowser compat の行き先
- JS で書く drop の扱い
- 部品の名前(spec / kit / host / shelf でよいか)
- sara と Tsubaki(置き換える / 並べる / sara は計算の芯だけ)
- door の値の符号化(JSON / CBOR / 小さな独自の形)
- registry から dylib を配るか
- dylib を何で読むか(ctypes / 別プロセス / runtime に入れる)
- native を組む platform
- runtime に静的リンクの場所を開く時期

## 選ばなかった道

- 写しのまま、ずれを CI で見張る: 写しの数だけ見張りが要り、ずれは「見つかる」だけで減らない。
- 三つの repo を一つにまとめる: runtime は Gecko の木そのもので、同期の仕組みが別物。分けたまま向きをそろえる。

## こうなる

- 約束を変えるときに直す場所が一つになる。registry は kit の tag を上げるだけで追いつく。
- spec の版を上げる手間が増える(minor は足すだけ、major は変える)。
