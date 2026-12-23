# nora-ui

noraneko の内蔵ページ(設定・Drops・新しいタブ・About)が共通に読む、色と文字組みと部品と言葉。
決まりは [ADR 0009](../../../docs/decisions/0009-pages-one-look.md)。

| file | 中身 |
|---|---|
| `tokens.ts` | 色(紙・墨・ページの色・強調)、文字組み、形。`mountUi("settings")` で頁に置く |
| `parts.tsx` | `Page` `Group` `Row` `Switch` `Mark` `Tile`(Preact) |
| `Rail.tsx` | 左の一覧。画面に見えているものを塗る(`spy.ts`) |
| `words.ts` | 言葉の切れ目と、折り返していい所(BudouX) |
| `ura.ts` | 「裏を見る」。pref `noraneko.pages.ura` |
| `i18n/` | `t("key")`。表は repo の `i18n/<言葉>/pages.json` |

```tsx
import { mountUi } from "@nora/shared/nora-ui/tokens.ts";
import { Page, Group, Row, Switch } from "@nora/shared/nora-ui/parts.tsx";
import { t, applyLang } from "@nora/shared/nora-ui/i18n/mod.ts";

mountUi("settings");
applyLang();
```

試験: `npm run test:ui`(言葉の引き方と、en-US と ja-JP の key が揃っているか)。
