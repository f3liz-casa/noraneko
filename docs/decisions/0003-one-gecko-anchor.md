# 0003. Gecko の版を gecko.lock 一か所に書く

- 状態: 提案
- 日付: 2026-12-19

## いまの様子

「この noraneko はどの Firefox で動くのか」が、一か所では言えない。

- runtime(noraneko-runtime)は Firefox 160.0 まで同期済み。dev は dl.f3liz.casa の最新を取る。
- tabbrowser の移植は、照合の刻印 239 個のうち 231 個が 143.0.1、いちばん新しいのが 155.0.1。最後に runtime で一周させたのも 155.0.1(`features/tabbrowser/UPSTREAM` と HANDOFF.md)。
- 素の Firefox で dev するときの版は `tools/lib/defines.rb` の `STOCK_FIREFOX_VERSION`(149.0.2)。

三つは別々のファイルにあり、ずれても誰も言わない。runtime は毎週 upstream に追いつくので、差は毎週広がる。

## 決めたこと(提案)

repo の根に `gecko.lock` を置き、Gecko にまつわる版をそこにだけ書く。

- `[runtime]`: runtime の Gecko の版と、その版を確かめた runtime の commit
- `[stock]`: 素の Firefox で dev するときの版
- `[tabbrowser]`: 刻印の無いメンバーの比べ先(いまの `UPSTREAM`)と、最後に runtime で通した tag

`tools/lib/defines.rb` と `upstream-diff.ts` はこれを読む。`deno task check:gecko` が三つの差を数えて、
開きすぎていたら言う(既定は警告だけ。`--strict` で落とす。`--remote` で runtime の main の版とも比べる)。
CI で毎回走らせるのは段階 2(runtime の同期 PR で noraneko を回す)でつなぐ。

## 選ばなかった道

- runtime の版を dev の取得にも固定する: dev が「最新の runtime」を取る今の動きを変えることになる。
  まずは書くだけにし、固定するかは段階 2(runtime の同期 PR で noraneko を回す)で決める。

## こうなる

- 版を上げるときは gecko.lock の一行を変える PR になり、何が何に合わせて動いたかが履歴に残る。
- `UPSTREAM` の一枚は gecko.lock に吸われて無くなる。
