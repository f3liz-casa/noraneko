# 0013. タブは Firefox のものを使い、noraneko は鏡だけを持つ

- 状態: 決定(2026-12-23、本人が「うん、いいよー」)
- 日付: 2026-12-23

## いまの様子

`features/tabbrowser/gecko-compat` は、Firefox の gBrowser を TypeScript で写して置き換えている。[0012](0012-solve-the-trouble-not-add-the-feature.md) の問いを、ここにも向けた。

- 何に困っていたか: タブを、DOM ではなくデータとして読みたい。
- それを解いているのは鏡(`state/store.ts`、169 行)で、鏡はタブの DOM の出来事を聞くだけ。写しは要らない。
- `features/tabbrowser` は全部で約 11,300 行。その外から、写しを使っている機能は一つも無い。
- 本家が動くたびに追う。162 では permanentKey、getSuccessor、最初のタブ、復元、窓の間の移動を直した。
- 静かにもずれる: `translateTabContextMenu` は「本家と照合した」刻印つきのまま文言の file を読んでおらず、
  タブの右クリックの行の名前が消えていた(2026-12-23 に直した)。

## 決めたこと

既定は Firefox のタブ。その上に鏡だけをつなぐ。`noraneko.tabbrowser.port` を true にすると、前の写しに戻る。
一つか二つの版を越えて困らなければ、`gecko-compat/` と `upstream-diff.ts` を消す。鏡と `ui/` は残す。

タブの UX は作り直す(本人の希望)。鏡を読み、動かすときは gBrowser の公開の名前だけを呼ぶ。写しには戻らない。

## 確かめたこと(162.0.1、linux-aarch64、headless)

- 試験は Firefox のタブで 11 本、写しで 12 本(listener は写しだけの試験)。どれも通る。
- 四本は値を記録するだけだったので、両方の値を並べて比べた。内側の控えと番号のほかに違ったのは二つ。
  - グループを後ろへ動かす: 写しでは並びが変わらず、`TabGroupMoved` も出なかった。Firefox のタブでは動く。
  - `tab.successor` を外から読めない(162 で private に)。次に選ばれるタブは、どちらも同じ。
- registry の drop と noraneko のほかの機能が触る gBrowser の名前は、162 の Firefox のタブに全部ある。
  drop を入れて動かすところまでは、まだ見ていない。

## 選ばなかった道

- 写しを追い続ける: いちばん揺れる所を、一人で毎月追うことになる。
- いますぐ消す: 実際に使ってみる前に、戻る道を無くさない。
