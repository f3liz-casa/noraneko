# 決めたこと(ADR)

設計の「なぜそうしたか」を、一つの決めごとにつき一枚で残す場所。
コードは「何をするか」を言うが、「なぜ他の道を選ばなかったか」は言わないので、ここに書く。

## 書きかた

- 名前は `NNNN-短い名前.md`。番号は増やすだけで、使い回さない。
- 中身は四つ: **いまの様子**(何に困っているか)、**決めたこと**、**選ばなかった道**、**こうなる**(良いことも、払うものも)。
- 状態は一つ: `提案` / `決定` / `置き換え済み(→ NNNN)` / `取り下げ`。
- 決めたことを変えるときは、古い一枚を書き換えずに、新しい一枚を足して古いほうを「置き換え済み」にする。

## 一覧

| 番号 | 題 | 状態 |
|---|---|---|
| [0001](0001-record-decisions.md) | 決めたことを ADR で残す | 決定 |
| [0002](0002-drops-as-the-contract.md) | Drops を noraneko 全体の契約にする | 提案 |
| [0003](0003-one-gecko-anchor.md) | Gecko の版を gecko.lock 一か所に書く | 提案 |
| [0004](0004-follow-the-runtime.md) | 新しい runtime で noraneko を毎日回し、通ったら gecko.lock を上げる | 提案 |
| [0005](0005-spec-in-one-place.md) | Drops の約束(spec)を noraneko の中の一か所に置く | 提案 |
| [0006](0006-kit-in-one-place.md) | drop を作る道具(kit)を noraneko の kit/ に一つ置き、registry は版で借りる | 提案 |
| [0007](0007-builtins-on-the-drop-road.md) | 内蔵の actor を drop と同じ道具で組み、同じ道で入れる | 提案 |
| [0008](0008-node-and-mise.md) | deno をやめて、Node と mise に揃える | 提案 |
| [0009](0009-pages-one-look.md) | 内蔵ページを一つの見た目と言葉にそろえる | 提案 |
| [0011](0011-firefox-settings-read-in-place.md) | Firefox の設定は写さずに、その場で読んで noraneko の設定に載せる | 提案 |
| [0010](0010-site-accounts-in-the-host.md) | 同じサイトのアカウントの切り替えを、本体の機能としてアドレスバーに置く | 提案 |
| [0012](0012-solve-the-trouble-not-add-the-feature.md) | 機能を足す前に困りごとへ戻る。ブラウザのほうから声をかけない | 提案 |
| [0013](0013-tabs-stay-firefoxs.md) | タブは Firefox のものを使い、noraneko は鏡だけを持つ | 決定 |
| [0014](0014-desk-and-later.md) | 帯は机。ほかの用事は「続き」に。つながりで、ひとりでにまとまる | 提案 |
| [0015](0015-one-way-in.md) | chrome の機能の入口は一つ。使われない土台は置かない | 提案 |
| [0016](0016-web-apps-on-firefox.md) | PWA は Firefox の仕組みに載せて、作り直す | 提案 |
| [0017](0017-trackpad.md) | トラックパッドは、途切れるところだけつなぐ | 提案 |
| [0018](0018-demo.md) | 見せるのは、頼まれたときだけ。noraneko が自分で動いて見せる | 提案 |
| [0019](0019-sidebar-and-vertical-strip.md) | サイドバーは呼んだら一枚だけ。縦の帯も机 | 決定(縦の帯の見た目は提案) |
| [0020](0020-find-a-feature.md) | 機能は、困りごとの言葉で見つかる。辞書は建てるときに読む | 提案 |
| [0021](0021-the-cat-may-sleep.md) | 猫が寝ていても、タブはそこにある | 決定(待つ長さと線引きは提案) |
| [0022](0022-settings-by-when.md) | 設定は、いつ触るかで並べる。声をかけるのは、同じ答えが三つそろってから | 決定(名前・置き場所・数は提案) |
| [0023](0023-settings-lobby.md) | 設定はロビーから。題はふつうの言葉で。入口を替えるのは、望んだ人だけ | 提案(入口は [0026](0026-menu-as-people-know-it.md) で変えた) |
| [0024](0024-ai-off-until-wanted.md) | AI の機能は、はじめから切っておく。翻訳だけ残す | 決定(線引きは提案) |
| [0025](0025-drops-page-in-order.md) | 足せるものの頁は「これは → 入れると → 戻すときは」の順。宣言した行だけを見せる。チェックは絵 | 提案 |
| [0026](0026-menu-as-people-know-it.md) | メニューはいつもの並びのまま。「設定」は noraneko の設定へ | 提案 |
| [0027](0027-small-video-window.md) | 動画の小窓は、Firefox の窓のまま。止めるボタンをまんなかに、止めたら絵の上をあける | 提案 |
