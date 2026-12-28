# ランキングを足す・変える

1. **同じ中身がもうないか確かめる**：`src/lib/meta.js` の `RECORDS` で、題名（`title`）と説明（`note`）を見る。題名はひねってあるので、説明のほうで探す（例：「ホームの試合でのゴール」は、もう「ホームの英雄」がある）。重なりを知らせるテストはない。
2. **計算**：`src/lib/calcs/records.js` に足す。回数を数えるだけなら `addCounts('id', 名前の配列, '点')`、ほかは `add('id', 名前, 並べかえ用の数, 表示する文字)`。GK を入れるかどうかなどのきまりは `CLAUDE.md`「表現のルール」。
3. **題名と説明**：`src/lib/meta.js` の3か所に、同じ `id` で足す。
   - `RECORDS`：題名・ひとこと・説明・出典。小さいほど上位なら `asc`、Football LAB のデータなら `upto`
   - `ICON_OF_RECORD`：アイコン（忘れると星になる。テストでは気づけない）
   - `CHAR_OF_RECORD`：はにわの絵
4. **応援のひとこと**：`src/data/cheers.csv` に `r,<id>,<文>` を10個以上。足りないと `npm test` が知らせる。
5. **英語**：ひとことは `src/i18n/dict-cheers.json`、題名と説明は `src/i18n/dict-pages.json`。題名と説明のもれは `npm test` では気づけないので、ビルドのあとに `npm run i18n:check` を打つ。
6. **順位の記録**：`npm run snapshot`（次の節で「↑」「↓」「NEW」を出すため）。
7. **更新履歴**：`src/data/updates.json` に足し、その英語も `dict-pages.json` に足す。
8. `npm test` → `npm run build` → `npm run i18n:check`（0件）→ `npm run preview` で日本語と英語を見る。

`id` は、計算・題名・ひとこと・順位の記録・ページの中の住所（`/ranking/#rank-<id>`）をつなぐ名前なので、あとから変えない。
