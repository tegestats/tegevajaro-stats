# 公開URL・検索（SEO）・Football LAB の切り替え

## 公開URLが決まったら
ポストのボタンを押すと X の投稿画面が開き（画像の添付や共有メニューは使わない）、文のあとにテゲスタ！のURL（トピック・ランキング・チームデータはそのページの該当カード（`/#t-〇〇`・`/ranking/#rank-〇〇`・`/players/#b-〇〇`。`data.js` の `sharePath`）、ほかはトップ）が付く。X ではそのURLにテゲスタ！のロゴのサムネイルが出る。ポスト文は改行を使わず1行（句点・空白でつなぐ）、本文の最後に「（第〇節時点）」（`site.js` の `roundLabel`。ダッシュボード版は試合データの最新の節。チームデータ・誕生日のポストには付けない）、最後に `#テゲバジャーロ宮崎 #テゲバ #テゲスタ`。公開URLは https://tegestats.com （2026年11月に取得した独自ドメイン。GitHub Pages のカスタムドメイン）。変えるときは次の3か所と、`worker/wrangler.toml` の `ALLOWED_ORIGIN` をそろえる。
1. `src/config/site.js` の `url`
2. `astro.config.mjs` の `site`（ドメイン）と `base`（ドメイン直下なら `/`）
3. 投稿の受付：`worker/wrangler.toml` の `ALLOWED_ORIGIN`（変えて `wrangler deploy`）と、Turnstile のウィジェットのドメイン
4. `.github/workflows/deploy.yml` の最後の IndexNow（`tegestats.com` が3か所）
5. 画像や予定表に入る文字：`src/lib/cards.js`（予想のカード）・`src/scripts/myxi.js`（スタメン予想の画像）・`src/lib/ics.js`（日程のカレンダー。`UID` を変えると、登録ずみの人の予定が二重になることがある）
6. カード（開発中）：`src/card/safety.astro` と `src/card/dict.json`
7. ダッシュボード版の `SITE_URL`（`index.html` の中。使っていれば）

もれは `git grep -n "tegestats\.com"` で探す（`docs/` と `tests/` の説明・例は、動きには関係しない）。
変えたら `npm run build` → トップのサムネイル（`og:image`）とポストのリンクを確認する。

## GitHub Pages と独自ドメインのはじめの設定
別の Organization やリポジトリで公開するときに、1回だけ行う。いまの本番も、この設定で動いている。

1. リポジトリの Settings → Pages → 「Build and deployment」の Source を **GitHub Actions** にする（ブランチからの公開ではない）。`deploy.yml` に要る秘密の値は、クイズの鍵 `QUIZ_KEY` だけ（`docs/quiz.md`）
2. Organization の Settings → Pages → 「Verified domains」でドメインを確認ずみにする（ほかの人に横取りされないため。表示された TXT レコードを DNS に足す）
3. リポジトリの Settings → Pages → 「Custom domain」にドメインを入れる。Actions で公開しているので、`CNAME` ファイルは要らない
4. ドメインを買った会社の画面で DNS を設定する
   - ドメイン直下：A レコード4つ `185.199.108.153`・`185.199.109.153`・`185.199.110.153`・`185.199.111.153`
   - `www`：CNAME で `<Organization の名前>.github.io`（リポジトリ名は付けない）
   - 値は変わることがあるので、[GitHub の公式の説明](https://docs.github.com/ja/pages/configuring-a-custom-domain-for-your-github-pages-site)で確かめる
5. DNS が行きわたったら（長いと1日ほど）、同じ画面の「Enforce HTTPS」を入れる
6. `main` に push し、Actions の「Deploy」が緑になったら、サイトを開いて確かめる

ドメインを引き継ぐときは、**新しいリポジトリで使う前に、前のリポジトリの Custom domain を外す**（同じドメインは2か所で使えない）。その間は、サイトが見られない時間ができる。

## 検索（SEO）
- ページのタイトルは「ページ名｜テゲバジャーロ宮崎｜テゲスタ！」（トップは「テゲスタ！ テゲバジャーロ宮崎のスタッツ・ランキング（非公式サポーターサイト）」）。説明（description）はページごとに書き、「テゲバジャーロ宮崎」を必ず入れる。新しいページを作ったら `<Base title=… description=…>` を渡す。
- canonical はページ自身の URL（`Base.astro` が自動で決める）。移転用の `/roots/`・`/lineups/` は noindex。
- `sitemap.xml`（`src/pages/sitemap.xml.ts`。新しいページを作ったら一覧に足す）と `robots.txt`（`src/pages/robots.txt.ts`）はビルドで作る。robots.txt はドメインの直下でしか読まれないので、独自ドメインにすると有効になる。
- 構造化データ（JSON-LD）は WebSite と、トップ以外のパンくず。
- 公開したら Google Search Console にサイトを登録し、`sitemap.xml` を送信する。「HTML タグ」で確認するときは `site.js` の `googleSiteVerification` に content の値を入れる（独自ドメインなら DNS の TXT レコードでも確認できる）。

## Football LAB の切り替え
- 掲載の許可は得ている（2026年11月に確認）。`footballLab: true` のまま公開してよい。
- `src/config/site.js` の `footballLab` を `false` にすると、Football LAB 出典のランキングとフッターの表記が消える。
- 問い合わせの結果「掲載不可」なら、`false` にしたうえで Football LAB 由来の CSV・列も**リポジトリから削除**する（公開リポジトリに置くこと自体が転載になるため）。
