# 0004. 新しい runtime で noraneko を毎日回し、通ったら gecko.lock を上げる

- 状態: 提案
- 日付: 2026-12-19

## いまの様子

runtime は毎週 upstream に追いつく(いまは 160.0、#120 で 162.0.1 へ)。tabbrowser の移植が通るのを
確かめたのは 155.0.1 が最後で、それも Mac の上で人が一周させた結果だった(HANDOFF.md)。
headless の試験は六本あるが、値を出すだけで、合否は人が読んで決めていた。

## 決めたこと(提案)

- `deno task test:tabbrowser`(tools/scripts/tabbrowser-headless.rb)が、六本の試験を一本ずつ
  まっさらな profile で起こし直して回し、合否を出す。通った、とするのは:
  script が投げないこと、段の中で投げて `ERR …` の字を返していないこと、
  listener.js で gBrowser が TabbrowserCompat であること、noraneko の JavaScript error が無いこと、
  `tests/headless/expect/<名前>.json` があればそこに書いた鍵が同じ値であること。
- `deno task feles-build prepare stage` は、建てて omni を結ぶところまでで止まる(CI 用)。
- `.github/workflows/follow-runtime.yml` が毎日(UTC 03:00)と手動で、dl.f3liz.casa の最新の runtime
  (linux aarch64)で上の二つを回す。通ったら gecko.lock の `[runtime]` を書き換えた PR を開く。
  全部の試験に控えがあってそれと一致したときだけ、`[tabbrowser] verified` も上げる。

## 選ばなかった道

- 設計案どおり、runtime の同期 PR(misc-pull-upstream)の中で回す: 同期 PR の時点では runtime は
  まだ焼けておらず、試す binary が無い。焼けるのは main に入ってから(Woodpecker)。
  だから「焼けて dl に並んだもの」を noraneko の側から毎日拾う。
- 控え(expect/)が無いうちは試験を落とさない: 落とさないと、今のずれが毎日見えない。
  控えが無くても、投げる・`ERR` を返すは確かに壊れているので落とす。

## こうなる

- runtime が tabbrowser を壊したら、その日のうちに赤くなる。どの試験のどの段かが artifact に残る。
- 控えを足していくほど、言えることが「動く」から「同じに動く」に強くなる。
  最初の控えは、通った run の artifact から `--record` で作る。
- 手元の x86_64 では 143.0.1 の runtime(GitHub release)でしか試せなかった。そこでは 155 用の
  compat が `ChromeUtils.predictRemoteTypeForURI` が無くて落ち、試験は正しく赤くなった。
