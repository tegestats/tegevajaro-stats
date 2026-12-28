# 投稿受付（Cloudflare）— 準備の手順

おすすめスポットの投稿から始まり、いまはリンク集・てげ好き・ほしい機能・掲載をやめる依頼・お問い合わせ・スコア予想・ハート（いいね！）も、この1つの Worker で受けています。

サイト本体（GitHub Pages）は静的なままです。投稿を受け取る部分だけを Cloudflare の無料枠に置きます。

- **Workers**：投稿を受け取る小さなプログラム（`src/index.js`）
- **D1**：投稿をためておくデータベース（公開しない）
- **Turnstile**：ボット対策（画像を選ばせない、目立たない確認）

このプログラムは投稿を「受け取ってためる」だけです。ためた投稿の中身を外に返す入り口は作っていません（返すのは、ハート・いいね！・スコア予想の数だけ）。中身を見るときは、Cloudflare にログインした手元の端末から取り出します（下の 6）。

**はじめて全部を用意するとき**は、下の 1〜5 を順に1回だけ行います。`schema.sql` には全部の機能の表が入っているので、流すのも1回です。機能ごとの「はじめて使うとき」は、動いている受付にあとから機能を足した人のための手順なので、飛ばしてかまいません（Discord の知らせを使うときだけ、その節の手順をします）。

## 1. Cloudflare のアカウントを作る
https://dash.cloudflare.com/sign-up でアカウントを作ります（無料プラン）。

## 2. Turnstile のキーを作る
1. Cloudflare のダッシュボードで「Turnstile」→「ウィジェットを追加」を開く
2. ドメインに `tegestats.com`（別のドメインで動かすときは、そのドメイン）を入れる（手元で試すなら `localhost` も）
3. ウィジェットのモードは「マネージド」
4. 表示された **サイトキー**（公開してよい）と **シークレットキー**（秘密）を控える

## 3. ログインとデータベースの作成（Mac のターミナル）
```sh
cd worker
npx wrangler@4.150.0 login                      # ブラウザで Cloudflare にログイン
npx wrangler@4.150.0 d1 create tegesta-spots    # 出てきた database_id を wrangler.toml に貼る
npx wrangler@4.150.0 d1 execute tegesta-spots --remote --file schema.sql
```

**別のドメインで動かすときは、ここで `wrangler.toml` の `ALLOWED_ORIGIN` を自分のサイトに変えます**（例：`https://example.com`。最後に `/` を付けない）。変えないと、投稿も予想もすべて断られます。カンマで区切って複数書けますが、**先頭はサイト本体**にします（予想の締め切りを、先頭のサイトの `/yosou.json` で確かめるため）。

## 4. 秘密の値を登録する（wrangler.toml には書かない）
まだ Worker がないので「作りますか」と聞かれたら、はいと答えます（先に 5 の deploy をしてから登録しても同じです）。
```sh
npx wrangler@4.150.0 secret put TURNSTILE_SECRET   # 2 のシークレットキーを貼る
openssl rand -hex 32                               # 出てきた文字列を次で使う
npx wrangler@4.150.0 secret put IP_HASH_SECRET     # 上の文字列を貼る
```

## 5. 公開して、サイトにつなぐ
```sh
npx wrangler@4.150.0 deploy     # https://tegesta-spots.〇〇.workers.dev が出る
```
`src/config/site.js` の `spots` に、次の2つを入れます。
- `api`：`https://tegesta-spots.〇〇.workers.dev/api/spots`
- `turnstileSiteKey`：2 のサイトキー

入れたあとは `npm run build` で確認して、コミット・push します。入れるまでのあいだ、フォームは「準備中」と表示されます。

## 6. たまった投稿を取り出す
```sh
npm run spots:pull     # リポジトリ直下の private/spots-inbox.json に保存（private/ は git に入らない）
```
取り出したら Claude に「おすすめスポットの投稿を整えて載せて」と頼みます。手順は `docs/spots.md` に書いてあります。

載せた・見送ったのメモをデータベースに残すとき：
```sh
npx wrangler@4.150.0 d1 execute tegesta-spots --remote --command "UPDATE submissions SET status='approved' WHERE id IN (1,2)"
npx wrangler@4.150.0 d1 execute tegesta-spots --remote --command "UPDATE submissions SET status='rejected' WHERE id IN (3)"
```

## 7. ハートを名前つきで見る
```sh
npm run spots:names    # spots.csv の id・名前を D1 の spot_names に入れ直す（スポットを足した・消したときに）
```
Cloudflare のダッシュボードの D1 → `tegesta-spots` → 「Explore Data」で `hearts_named` を開くと、スポットの名前とハートの数が多い順に並びます（ハートなしは 0）。見るだけにして、ここで書き換えないでください。

## 守りのしくみ
- 入口は `/api/spots`・`/api/links`・`/api/suki`・`/api/want`・`/api/removal`・`/api/contact`（投稿）と、`/api/hearts`・`/api/likes`・`/api/yosou`（押す・予想する）です。押す・予想するの3つは Turnstile を使わず、同じ回線から1日1回（予想は1試合1票）で数えます。送り元は `ALLOWED_ORIGIN`（サイトのドメイン）に限ります。
- Turnstile の確認に通らない送信は受けません。確認サービスにつながらないときも受けません。
- 連投の対策は3つです。
  - Turnstile の確認を毎回必須にしています。確認の合格証は1回しか使えません。
  - 同じ回線（IP）からの投稿は、1日 `IP_DAILY_LIMIT` 件（初期値10）までです（日本時間）。IP アドレスそのものは保存しません。その日だけ有効な鍵で HMAC-SHA256 にした値（元には戻せない）と件数を2日間だけ置き、毎日自動で消します。
  - 同じ日に、場所の名前とひとことが同じ投稿は受けません。空白・記号・大文字小文字・全角半角のちがいは同じとみなします。比べるための値は2日で消します。
- 上限の件数を変えるときは `wrangler.toml` の `IP_DAILY_LIMIT` を書き換えて deploy し、フォームの説明文の数字（`src/components/SpotForm.astro`・`LinkForm.astro`・`src/pages/contact.astro`）もそろえます。
- 中身の点検：
  - 長さの上限（名前60・ひとこと300文字、送信全体4KB）を設けています。エリアの欄は今のフォームにはありません（受け取り側は空でも受け付けます）。
  - URL・見えない文字・制御文字は受けません。
  - X アカウントの形を確認します（英数字と _ の15文字まで）。
  - ボット用のおとり欄を置いています。
- データベースへの書き込みは、値を埋め込まない形（プレースホルダー）で行います。

## 弱いところ（知っておくこと）
- **同じ回線の人が多いと、上限に届くことがあります。** スタジアムの Wi-Fi などで同じ日に10件を超えると、その回線からはその日投稿できなくなります。
- **回線を変えると、上限はすり抜けられます。** VPN や回線の切り替えで別の IP になるからです。Turnstile を毎回必須にしていることと、載せる前の確認で補っています。
- **X アカウントは本人か確かめられません。** 入力どおりに載せる設定なので、なりすましに気づいたら消してください。

## 料金
Workers・D1・Turnstile とも無料プランで始められます。このサイトの投稿数なら無料枠に収まる見込みですが、上限の数字は変わることがあるので、Cloudflare の料金ページで確かめてください。

## リンク集への情報提供（/api/links）
リンクのページ（`/links/#post`、`src/components/LinkForm.astro`）から、URL だけを受け付けます。おすすめスポットと同じ Worker・同じ Turnstile・同じルール（1日10件・同じ URL は1日1回。件数はスポットとは別に数える）です。

はじめて使うとき（1回だけ）：
```sh
cd worker
npx wrangler@4.150.0 d1 execute tegesta-spots --remote --file schema.sql   # link_submissions の表を足す（ほかの表はそのまま）
npx wrangler@4.150.0 deploy
```

届いた URL を見る：
```sh
npm run links:pull     # private/links-inbox.json に保存
```
載せたら `src/data/links.csv` に1行足し（URL を開いて、テゲバの情報を発信しているか・今も動いているかを確かめてから）、status を approved / rejected に：
```sh
npx wrangler@4.150.0 d1 execute tegesta-spots --remote --command "UPDATE link_submissions SET status='approved' WHERE id IN (1)"
```

## 掲載をやめる依頼（/api/removal）
`/contact/#removal` のフォームから、対象（s〇・l〇）と理由・ひとことだけを受け付けます（連絡先は受け取らない）。ルールはほかの受付と同じ（Turnstile・1日10件・同じ対象は1日1回）。

はじめて使うとき：`schema.sql` を流し直して（`removal_requests` の表が増える）`deploy`。届いたものは `npm run removals:pull` で `private/removals-inbox.json` に。対応の方針は `docs/spots.md`「掲載をやめる依頼」。

## お問い合わせ（/api/contact）
`/contact/#contact` のフォームから、種類（権利者の方から・内容のまちがい・掲載をやめてほしい・その他）・お名前や団体名（任意）・返信先（任意）・内容（1000字まで）を受け付けます。ルールはほかの受付と同じ（Turnstile・1日10件・同じ内容は1日1回）。

はじめて使うとき：`schema.sql` を流し直して（`contact_requests` の表が増える）`deploy`。届いたものは `npm run contacts:pull` で `private/contacts-inbox.json` に。権利者の方からの連絡は、確認できしだい取り下げ・修正する（`/about/` に書いた方針）。対応したら status を done に：
```sh
npx wrangler@4.150.0 d1 execute tegesta-spots --remote --command "UPDATE contact_requests SET status='done' WHERE id IN (1)"
```

## 8. みんなのスコア予想（/api/yosou）
- サイトのトップ・日程・/yosou/ に出る「みんなのスコア予想」の受付です。名前は受け取らず、同じ回線から1試合1票（キックオフまでは変えられる）。負け予想は受けません。
- 受け付ける試合とキックオフの時刻は、サイトの `/yosou.json`（毎日のビルドで作る）を見ます。キックオフを過ぎたら締め切ります。
- 回線のハッシュ（yosou_votes）は試合の3日後に数だけ yosou_tally にまとめて消します（毎日の scheduled）。

はじめて入れるとき（テーブルを足して、Worker を更新）：
```sh
cd worker
npx wrangler@4.150.0 d1 execute tegesta-spots --remote --file schema.sql   # IF NOT EXISTS なので、何度実行してもよい
npx wrangler@4.150.0 deploy
```
Worker を更新してから、サイトを push します（先にサイトを出すと、予想ボタンが「送信できませんでした」になります）。

予想の数を見るとき：
```sh
npx wrangler@4.150.0 d1 execute tegesta-spots --remote --command "SELECT match, gf, ga, COUNT(*) AS n FROM yosou_votes GROUP BY match, gf, ga ORDER BY match, n DESC"
```

## 届いたことを Discord に知らせる

宮崎のおすすめ（おすすめスポット）・リンク集・てげ好き・ほしい機能・掲載をやめる依頼・お問い合わせが届くと、Discord のチャンネルに通知します（ハート・いいね！・スコア予想は数が多いので知らせません）。お問い合わせの返信先は通知に載せません。

はじめて使うとき：
1. Discord で自分だけのサーバーを作り、通知を受けるチャンネルの「チャンネルの編集 → 連携サービス → ウェブフック → 新しいウェブフック」で「ウェブフックURLをコピー」。
2. 次のコマンドで URL を秘密の値として登録する（`wrangler.toml` やコードには書かない）。登録するとすぐ効く。

```
cd worker
npx wrangler@4.150.0 secret put DISCORD_WEBHOOK   # 1 の URL を貼る
npx wrangler@4.150.0 deploy
```

- テスト用の Worker（`--env test`）には登録しない（250件の試し投稿で通知が鳴らないように）。
- 通知を止めるときは `npx wrangler@4.150.0 secret delete DISCORD_WEBHOOK`。URL が漏れたら Discord でそのウェブフックを消して作り直す。
