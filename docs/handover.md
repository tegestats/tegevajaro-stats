# はじめて見る人へ（全体の作りと、引き継ぎに要るもの）

テゲスタ！のコードをはじめて見る開発者・運営を引き継ぐ人のための入口。くわしい手順はそれぞれの文書にある。

## 1. 全体の流れ

```
src/data/*.csv・*.json   元のデータ（手で直すのはここ）
   ↓ src/lib/data.js     読みこみ
   ↓ src/lib/calcs.js    ランキング・話題の計算（題名と説明は src/lib/meta.js）
   ↓ src/pages・src/components   ページ
   ↓ npm run build       dist/ に HTML・画像を書き出す
GitHub Pages             tegestats.com
```

- サイト本体は、書き出した HTML を置くだけ。ページを開くたびに動くサーバーのプログラムはない。
- 投稿・予想・ハートの受付だけ、別の場所（Cloudflare Workers）で動く。中身は `worker/`。サイトとは別に公開する。
- テゲサポカード（`src/card/`・`worker-card/`）は、テスト用サイトだけの機能。本番のビルドには入らない。

| 場所 | 中身 |
|---|---|
| `src/data/` | 試合・選手・スポット・声などのデータ |
| `src/lib/` | 計算と、表示用の文字づくり |
| `src/pages/`・`src/components/`・`src/layouts/` | ページ・部品・共通の外枠 |
| `src/scripts/` | ブラウザで動く処理。全ページのものは `site.js` と `lively.js` |
| `src/styles/` | 見た目。`global.css` のはじめに目次と注意がある |
| `src/config/` | サイトの設定（`site.js`）・メニュー（`nav.js`）・相手クラブなど |
| `src/i18n/` | 英語表示の辞書 |
| `integrations/` | ビルドの仕上げ（日本語の改行・ファイル名の固定） |
| `worker/`・`worker-card/` | 受付のプログラム |
| `test-site/` | テスト用サイトのパスワードの入口 |
| `tools/` | データの取りこみ・点検・画像づくりの道具（使い方は各ファイルの先頭） |
| `tests/` | 計算とデータの検算（`npm test`） |
| `dashboard/` | 確認用の別版の控え。サイトのビルドには使わない |

ファイルごとの説明は [structure.md](structure.md)。

## 2. 準備

- Node.js（版は `.nvmrc`）と git。`npm ci` で部品を入れる。
- `npm test`（検算）→ `npm run build` → `npm run preview` で、本番と同じ形を手元で見られる。秘密の値は要らない。
- 背番号の絵を作り直すときだけ、Python 3 と Pillow が要る（`tools/jersey_numbers.py`・`jersey_mask.py`）。
- カードのシャツの元の絵を変えるときだけ、`sharp` と `@shuding/opentype.js` が要る（`tools/card_shirt.mjs`。`package.json` には書いていない）。

## 3. 公開

| 何を | どうやって | くわしく |
|---|---|---|
| サイト | `main` に push すると GitHub Actions がテスト → ビルド → 公開。毎日 0:05 にも作り直す | `.github/workflows/deploy.yml`・[publish.md](publish.md) |
| 投稿の受付 | `worker/` で `wrangler deploy`（サイトとは別に、手で出す） | [worker/README.md](../worker/README.md) |
| テスト用サイト | `npm run deploy:test` | [test-site.md](test-site.md) |

**順番に注意**：受付の入口を足したときは、Worker を先に出してからサイトを push する。

## 4. ふだんの作業

- 試合のたび：[update-match.md](update-match.md)
- 選手の加入・退団：[roster.md](roster.md)
- 届いた投稿：[spots.md](spots.md)・[suki.md](suki.md)・[wants.md](wants.md)（リンク・掲載をやめる依頼・お問い合わせは [worker/README.md](../worker/README.md)）
- シーズンが変わったら：`src/config/categories.js`（相手のカテゴリ）・`src/config/clubs.js`（J2 のクラブ）・`src/lib/calcs.js` の祝日の一覧・`src/config/site.js` を見直す。`2026/27` と直接書いてある所もあるので、`git grep "2026/27"` で探す

## 5. 使っているサービス

| サービス | 使いみち |
|---|---|
| GitHub（Organization `tegestats`） | コード・自動の公開（Actions）・サイトの置き場所（Pages） |
| 独自ドメイン `tegestats.com` | サイトの住所。GitHub Pages につないでいる |
| Cloudflare Workers・D1 | 投稿の受付とデータベース（本番 `tegesta-spots`、テスト用 `test-tegesta-api`・`test-tegesta-card`） |
| Cloudflare Turnstile | ボット対策 |
| Cloudflare Web Analytics | アクセス解析（Cookie なし） |
| Cloudflare Pages | テスト用サイト |
| Discord | 投稿が届いた知らせ |
| Google Search Console・IndexNow | 検索サイトへの登録と更新の知らせ |

## 6. 秘密の値（名前だけ。値はコードにも文書にも書かない）

| 名前 | 置き場所 | 使いみち |
|---|---|---|
| `TURNSTILE_SECRET` | 各 Worker | Turnstile の確認 |
| `IP_HASH_SECRET` | 各 Worker | 回線の情報を元に戻せない形にする鍵。**入れ忘れても止まらず弱い鍵で動いてしまう**ので、必ず入れる |
| `DISCORD_WEBHOOK` | 各 Worker（なくても動く） | 知らせの送り先 |
| `TEST_SITE_PASSWORD` | Cloudflare Pages | テスト用サイトのパスワード |
| カードの控えの鍵ファイル（場所は `CARD_BACKUP_KEY` で変えられる） | 控えを取るパソコン | カードの控えの暗号（`tools/card_backup.mjs`） |

- 引き継ぐときは、値を渡すのではなく作り直す。
- GitHub Actions に登録する秘密の値はない。
- `src/config/site.js` の Turnstile のサイトキーとアクセス解析のトークン、`public/` の IndexNow の鍵は、公開してよい値。持ち主のアカウントにひもづくので、引き継ぐときは入れかえる。
- 秘密ではない設定（送り元の制限・1日の上限など）は、それぞれの `wrangler.toml` にある。

## 7. データの出典と許可

出典と使い方の一覧は、サイトの「このサイトについて」（`src/pages/about.astro`）が正。

- **許可や利用の条件は、いまの運営者（個人・収益なし）を前提にしている。** 運営する人や目的が変わるときは、そのまま使えると考えず、出典元に確かめ直す。
- とくに Football LAB は、規約が「個人での利用・引用元の明記・収益なし」を条件にしている。使えなくなったときの外し方は [publish.md](publish.md)「Football LAB の切り替え」。
- チャントは宮崎ブーゲンビリーバーの作品。歌詞は載せない（[chants.md](chants.md)）。
- 投稿された声は、てげ好きのページに載せることへの同意をもらったもの（フォームの同意の欄）。運営が変わるときやほかの場所で使うときは、同意の範囲を確かめる。D1 に残っている投稿・お問い合わせ（返信先を含む）も同じ。
- 選手の写真とクラブのエンブレムは使っていない。

## 8. ライセンス

| もの | ライセンス・出どころ |
|---|---|
| Noto Sans JP・Anton・Saira Semi Condensed（画像用の字体） | SIL Open Font License 1.1（`src/assets/fonts/` の `OFL.txt`・`Anton-OFL.txt`・`Saira-OFL.txt`） |
| Oswald（背番号の絵の字体） | SIL Open Font License 1.1（`tools/assets/oswald-OFL.txt`） |
| 市町村の地図 | 国土数値情報（行政区域データ。国土交通省）を加工。出典の表記が要る（フッター） |
| 部品（npm） | それぞれのライセンス。一覧は `package.json` |
| サイトのコード・文章・絵 | ライセンスはまだ決めていない（`LICENSE` ファイルなし） |
| 試合・選手のデータ | 権利は各出典元 |
