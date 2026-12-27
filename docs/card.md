# テゲサポカード（/card/）

いまは**テスト用サイトだけ**（`SITE.test`）。本番のページ・メニュー・サイトマップ・英語の辞書・接続先には入らない（`tests/card.test.js` で確かめている）。

## しくみ
- 中身は QR（URL の `#` より後ろ）で渡す。`#` より後ろはサーバーに送られない。計算と QR の形は `src/lib/cardcore.js`、署名は `cardsign.js`、使えない言葉は `cardtext.js`。
- 画面は `src/card/`（`main.js` 画面・`store.js` 端末の記録と自動保存・`view.js` カードの絵とポスト用画像・`stage.js` 演出・`safety.astro` 安全の説明・`options.json` 応援スタイル・`dict.json` 英語）。
- 受付は `worker-card/`。**投稿受付（`worker/`）とは別の Worker・別のデータベース**なので、カードがこわれても投稿・予想・ハートは止まらない。ただし、1日の上限は Cloudflare のアカウント全体で数える（下の「人数の目安」）。
- 鍵は2組。交換用QR と SNS用QR は別の鍵で署名する。「SNSで知り合った人に会ったとき、私だとわかるようにする」を選んだ人だけ、両方を読んだ人の画面で同じ人だとわかる。
- 交換用QR の30分の期限は、読んだスマホの時計で確かめている。中身そのものは、期限のあとでも読み取れる（安全の説明にも書いてある）。
- 保存：先にスマホの中へ、あとからサーバーへ。続けて変えた分は1回にまとめる。失敗したら、間隔をのばし・ばらして送り直す（最長30分ほど）。ページを開いたときは番号（`rev`）だけを比べ、変わった分だけ受け取る。

## テスト用に出す
はじめの1回だけ（済んでいる）：データベース `test-tegesta-card-db` を作る → `worker-card/wrangler.toml` に番号を貼る → 表を作る → Worker を出す → 秘密の値を入れる。

```sh
cd worker-card && npx wrangler@4.150.0 d1 execute test-tegesta-card-db --env test --remote --file schema.sql && npx wrangler@4.150.0 deploy --env test
```

- 秘密の値：`TURNSTILE_SECRET`（テスト用の値）・`IP_HASH_SECRET`（長いランダムな文字列）・`DISCORD_WEBHOOK`（知らせの送り先。入れなければ送らない）。
- サイトは `npm run deploy:test`。
- 手元で動かす：`worker-card/.dev.vars` に秘密の値、`npx wrangler@4.150.0 dev --env test --port 8799`、サイトは `PUBLIC_CARD_API=http://localhost:8799/api/card/ npm run build:test`。**終わったら、必ず何も付けずに作り直してから出す**（`deploy:test` は作り直すので、そのままでよい）。

## 運営がすること
どれも、いまはテスト用のデータベースだけを見る（`tools/card_admin.mjs`・`card_backup.mjs` の `TARGET`）。

| したいこと | コマンド |
|---|---|
| 数を見る | `npm run card:stats` |
| 通報されたカードを1枚だけ見る | `npm run card:show 報告番号 理由` |
| カードを止める | `npm run card:stop 報告番号 理由` |
| 止めたカードを戻す | `npm run card:start 報告番号 理由` |
| 控えを取る（週1回） | `npm run card:backup` |
| 控えから戻せるか確かめる | `npm run card:backup:check` |

- 見た・止めた日と理由は `card_views` に残る。友達の一覧・メモ・行った試合・鍵は出さない。全員の名前や友達関係の一覧を出す機能は作らない。
- 報告番号は、友達のカードの画面に出る10文字。交換用QR と SNS用QR で番号がちがう（どちらでも同じカードが見つかる）。
- 止めたカードは、新しく友達に登録できなくなり、本人は保存と交換ができなくなる（消すことはできる）。もう渡したカードは、相手のスマホに残る。電波がないときは登録を進めて、つながったあとで確かめて外す。

### スイッチ（30秒以内に効く）
`enabled`（全体）・`create`（新しく作る受付だけ）・`sns`（SNS用QR だけ）。`'0'` で止まり、`'1'` で戻る。全体を止めている間も、顔認証で開いて消すことはできる。

```sh
cd worker-card && npx wrangler@4.150.0 d1 execute test-tegesta-card-db --env test --remote --command "UPDATE card_flags SET v = '0' WHERE k = 'create'"
```

### 同じ回線の上限
新しく作るときだけ。ふだん1日300・10分60、試合の日だけ1日1,500・10分300（`wrangler.toml` の `CARD_CREATE_…` と `…_GAME`）。試合の日は `src/lib/carddays.js`（`npm run card:names` で日程から作る）。

### Discord への知らせ
週1回（月曜）のまとめ／保存の失敗が20件以上かつ前の7日の平均の3倍以上になった日に1回／1日の上限の50%・80%（カードの分だけの見積もり）／カードが300・1,000・3,000枚になったとき。名前や番号は入らない。

## 人数の目安（2026-12-27 に手元で実測）
手元のデータベースに1万枚・友達20人ずつ（約20万枚）＋友達500人の人を入れて `tools/card_load.mjs` で測った。データベースの大きさは約100MB。速さは手元の Mac の値で、実際は通信の時間が足される。

| すること | 読み | 書き | まんなかの速さ |
|---|---|---|---|
| 開く（変わりなし） | 2行 | 0行 | 13ms |
| 開く（全部・友達20人） | 46行 | 0行 | 19ms |
| 開く（全部・友達500人） | 1,004行（107KB） | 0行 | 6ms |
| カードを保存 | 5行 | 1行 | 23ms |
| 友達を1人登録 | 5行 | 3行 | 28ms |
| 新しく作る | 4行 | 12行 | − |
| 顔認証で開く | 6行 | 6行 | − |

無料プランの上限（アカウント全体・1日）は、受付10万回・読み500万行・書き10万行。ここから計算すると：
- **はじめての人**（作る＋6回直す＋4人と交換）は、書き約30行・受付約30回 → **1日およそ3,000人**まで。
- **もう作ってある人**（4人と交換）は、書き約12行・受付約20回 → **1日およそ5,000人**まで。
- 投稿・予想・ハートも同じ10万回の中なので、2,000人をこえそうなら有料プランに切りかえる。上限に届くと、その日の残りは**カードも投稿受付も**止まる（スマホの中のカード・QR・登録は使える）。

### 有料プランへの切りかえ
1. Cloudflare の画面 → Workers & Pages → Plans → Workers Paid（月5ドルから）。アカウント全体に効き、プログラムの出し直しは要らない。
2. `worker-card/wrangler.toml` の `LIMIT_REQ`・`LIMIT_READ`・`LIMIT_WRITE` を、1か月の込みの量（受付1,000万回・読み250億行・書き5,000万行）を30で割った数に変えて出し直す（Discord の知らせの基準になる）：`330000`・`830000000`・`1600000`。

## 控え（週1回）
- `npm run card:backup`：データベースを取り出し、手元の空のデータベースに戻せるかを確かめてから、暗号にして `private/card-backup/` に置く。28日より古いものは消す。月曜の Discord のまとめにも「控えを取る日です」と出る。**自動では動かないので、手で打つ。**
- 鍵は `~/.tegesta/card-backup.key`。なくすとどの控えも開けないので、パスワード管理アプリなどにも写しておく。
- 本当に戻すとき：① 7日以内なら、まず Cloudflare の Time Travel（`npx wrangler@4.150.0 d1 time-travel restore`）。② それで戻せなければ `node tools/card_backup.mjs open 出す先.sql` → 空のデータベースを作って `d1 execute --file` → `wrangler.toml` の番号を変えて出し直す。書き出した SQL はすぐ消す。
- 戻すと、控えのあとに消したカードも戻ってしまう。戻したら、そのことをページで知らせる。

## グッズはやめた（2026-12-28）
- 「持っているグッズ」と「グッズの交換」は、作りがむずかしく、「あると言ったのになかった」などでもめる原因になりそうなので、本人の判断でやめた。もう一度足さない。
- QR の項目の番号 4・10・11 は、グッズに使っていた。別のものに使わない（前の QR は、そこだけ飛ばして読む）。
- スマホとサーバーに残っていた分は、カードのページを開いたときに消える（`main.js` の `dropGoods`）。

## 直すとき
- 版の番号：カードや QR の形を変えるときは `CARD_V` を上げ、`migrate` に古い版の読みかえを足す。公開したあとは `tests/fixtures/card-v1.json` を作り直さない。
- 応援スタイル：`src/card/options.json`。番号（`id`）は使い回さない。やめるものは `off: true`。
- 称号：`cardcore.js` の `ERA_TITLES`・`OTHER_TITLES`。文を足したら `src/card/dict.json` に英語も足す（足りないと `npm test` で止まる）。
- 選手が変わったら `npm run card:names`（選手とまちがえやすい名前を止める一覧。`npm test` で古いとわかる）。

## 安全の説明と、実際の動きの照らし合わせ（2026-12-27）
文を変えたら、ここと動きを確かめる。

| `/card/safety/` の文 | 確かめた場所 |
|---|---|
| 「見せない」にした項目は QR に入らない | `tests/card.test.js`「見せない項目は、未入力とまったく同じ」 |
| 「見せる」にした試合は、共通でないものも QR に入る・残るのは共通だけ | 同「一緒だった試合」 |
| 交換用QRは30分・SNS用QRは期限なし、試合は入らない | 同「QR：入れて読むと同じ中身」 |
| 別の鍵・選んだときだけ同じ人とわかる | 同「SNS用QR は別の鍵」 |
| 署名で確かめるのは、同じカードかどうかだけ | 同「署名」 |
| 顔や指紋・メール・位置情報・パスワードを預からない | `store.js`（送るものは `sync`・`create` の中身だけ）、`schema.sql` に欄がない |
| 回線の情報は元に戻せない形で短い期間だけ | `ipHash`（日ごとに変わる）、`card_counts` は翌々日までに消す |
| 日ごとの数だけ・名前や番号は入れない | `worker-card/test/card.test.js`「利用状況」 |
| 通報のときに1枚だけ見て、日と理由を記録 | `tools/card_admin.mjs` |
| 消すとサーバーからも消える・2年で消す | 同テスト「全部消す・2年」 |
| 控えに最長5週間ほど | 28日で消す＋週1回なので35日。Time Travel は無料7日・有料30日 |
| 友達のカードを消しても相手に伝わらない | 相手に知らせる処理がどこにもない |
| 別のスマホから全部閉じられる | `worker-card/test/card.test.js`「ほかのスマホを全部閉じる」 |

## 本番に出すとき（まだしない）
1. 安全の文を決める（称号は 2026-12-27 に決定ずみ）。`src/card/safety.astro` と個人情報の文を見直す。
2. `worker-card/wrangler.toml` に `[env.production]` を足し（`TEST_MODE` なし・`ALLOWED_ORIGIN` は `https://tegestats.com` だけ）、本番のデータベースと秘密の値を作る。
3. `site.js` の `cardApi`・`astro.config.mjs` の `cardPages`・`nav.js` の `test: true`・`i18n-data.js`・`about.astro` の `SITE.test` を外し、`sitemap.xml.ts` に `card/` を足す。`tests/card.test.js` の「本番のビルドには入らない」も直す。
4. `tools/card_admin.mjs`・`card_backup.mjs` の `TARGET` を本番に変える。
5. 顔認証の鍵は `tegestats.com` 専用。テスト用サイトのカードは本番に移せない。
