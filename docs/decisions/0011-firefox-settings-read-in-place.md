# 0011. Firefox の設定は写さずに、その場で読んで noraneko の設定に載せる

- 状態: 提案
- 日付: 2026-12-23

## いまの様子

- noraneko の設定(about:nora:settings)には noraneko 自身の pref しか無く、Firefox の設定は about:preferences に
  別に開く必要があった。本人が 2026-12-23 に「noranekoの設定にFirefoxの設定を載せて、noranekoの設定ページを、
  追従しやすくして」「設定の構造化もし直して」と頼んだ。
- Firefox 162 の about:preferences は、設定を宣言で持っている。
  - `browser/components/preferences/config/*.mjs` が `Preferences.addSetting` で一つずつ、
    `SettingGroupManager.registerGroups` でまとまり(group)に登録する。見える条件・依存・文言の id もここにある。
  - `<setting-group>` が group を一つ描く。`config` と `getSetting` を渡せば動く(`main.js` の `initSettingGroup`)。
  - 文言は Fluent(`preferences.ftl` ほか)。何を読むかは `preferences.xhtml` の `<link rel="localization">`。
  - 頁(pane)の組み合わせは `preferences.js` の `CONFIG_PANES`(script の中の変数なので外から import はできない)。
- 版ごとに中身(pref の名前、見える条件、文言)は動く。写すと、版を上げるたびに写し直しになる。

## 考えたやり方

1. **その場で読む(採る)**: about:nora:settings の窓に config/*.mjs をそのまま読み込み、Firefox 自身の
   `<setting-group>` で描く。noraneko が持つのは「どの節に、どの group を置くか」の対応表だけ。
2. 写す: pref と文言を noraneko 側に書き直す。見た目は思いどおりだが、版ごとに追いかける量がいちばん多い。
3. about:preferences を iframe で埋める: 追従はただだが、並びを組み直せず、見た目も二つになる。

## 決めたこと(提案)

- 1 を採る。`browser-features/settings/src/firefox/`:
  - `groups.ts` 節と group の対応表(SECTIONS)、あえて置かない group(HIDDEN)、読まない config(SKIP_MODULES)。
  - `host.ts` 読むものの名前も about:preferences 自身から取る(`preferences.xhtml` の ftl・部品・部品の css、
    `preferences.js` と `main.js` に書かれた config/*.mjs)。取れないときだけ 162 で確かめた控えの一覧を使う。
    config が当てにする窓の global(`gotoPref`、`gSubDialog`、`canShowAiFeature`、`confirmRestartPrompt`、
    `NimbusFeatures`、`gMainPane` など)は穴を埋める。凝ったものは about:preferences の該当の頁を開いて渡す。
    pref の足し忘れ(about:preferences では main.js が先に足しているもの)は、今の型で足す。
  - `FirefoxGroup.tsx` group を一つ `<setting-group>` で描く。
- Firefox の部品の色と角は、Firefox の色の名前(design tokens)を nora-ui の値に置き換えて合わせる(styles.ts の `.nf`)。
  頁全体の css(common.css)は読まない。
- 設定の並びを、使う人がよく触る順に組み直す: 見た目と読みやすさ / タブとページ / 新しいタブと起動 / さがす /
  ダウンロード / ことば / プライバシーと安全 / パスワードと自動入力 / コンテナ / ほかの Firefox の設定。
  一つの節に noraneko 自身の pref(頭)と Firefox の設定(後ろ)が並ぶ。節の終わりに about:preferences の続きへの入口。
- 一度に見せるのは一つの節だけ(`about:nora:settings#look` のように # が節)。2026-12-23 に本人が、全部が一枚に
  並ぶと分かりにくい、巻いたときにどこにいるか分からない、と言った。節の中はまとまりごとに一枚。
  レールは、いまの節の下に節の中のまとまりを並べて、画面に見えているものを全部、ひと続きに塗る(`nora-ui/spy.ts`)。
  Drops はレールの一段目の別の頁なので、設定の節からは外した(古い `#drops` は about:nora:drops へ送る)。
  裏(Firefox の設定との差、特権の確認)は、裏を見ているときだけレールに出る節。
- Mozilla の宣伝・アカウントと同期・更新(noraneko は About が持つ)・作り直し中の画面にだけ出る札は置かない。
- 送っていないものの行は出さない(2026-12-24、本人が決めた)。noraneko-runtime は利用データを送る部分を組み立てで
  切ってあるのに、「技術データと対話データを NyanRus に送信する」と「毎日の使用頻度を NyanRus に送信する」が
  入った形で出ていた。`AppConstants.MOZILLA_OFFICIAL` でないときだけ外す(UNSENT_ROWS)。about:preferences からも、内蔵の actor
  (`webext-actors/about-preferences`)が同じ行を外す。
  その中にあった、拡張機能のおすすめと調査の行は、いまも働くので残す。
- 作り直し中(`inProgress`)の group は、Firefox と同じく `browser.settings-redesign.enabled` が切れているあいだ出さない。

## 追従のしかた

- 裏の「Firefox の設定との差」に、版を上げたときのずれが名前で出る。
  - 置き場の無い Firefox の設定: Firefox で増えた group。`groups.ts` で節か HIDDEN に一行足す。
  - 見つからない group: 名前が変わったか消えた。`groups.ts` を直す。
  - 読めなかったもの: config が新しい global を当てにし始めたなど。`host.ts` の穴埋めを足す。
- 162 の本物の preferences.xhtml / preferences.js / config/*.mjs で、読む名前と group の置き場を確かめた
  (置き場の無いもの 0、見つからないもの 0)。

## まだ確かめていないこと

- 実際の 162 の窓で描いたときの見た目と動き(sandbox に browser が無い)。とくに、小窓(gSubDialog の代わりに
  タブの小窓)、再起動の確認、Fluent の訳が後から足した ftl で入るか、`etpStatus` などの札が単体で動くか。
- noraneko の言葉(関西など)と Firefox の訳の言葉は別々に決まる。Firefox の部分はアプリの言語になる。
