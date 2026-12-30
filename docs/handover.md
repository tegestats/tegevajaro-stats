# はじめて見る人・運営を引き継ぐ人へ

全体の作りと動かし方は、先に [README](../README.md) を読む。ここには、運営に要るサービス・秘密の値・許可と、引き渡すときに確かめることを書く。

コードを渡すだけではサイトは動かない。**アカウント・秘密の値・データの許可**も、別に引き継ぐ必要がある。

秘密の値（鍵・パスワード）は、この文書にもリポジトリにも書かない。

## 1. 渡す前に決めること・確かめること

- [ ] **Football LAB のデータ**：いまの掲載の許可は、今の運営者（個人・収益なし）が今のサイトについてもらったもの。規約は「個人での利用・引用元の明記・収益なし」を条件にしている。運営が変わるときは、改めて確かめる。許可が取れるまでは `src/config/site.js` の `footballLab` を `false` にすると、その表とフッターの表記が消える（`docs/publish.md`）
- [ ] **Jリーグ公式の記録・各メディアの情報**：個人で楽しむ範囲のサイトとして使ってきた。団体が運営するときの扱いを確かめる
- [ ] **テゲサポの投稿**（てげ好き・スポット・リンク）：投稿した人は、テゲスタ！に載ることに同意している。運営が変わることを知らせるか、引き継ぐ範囲をどうするかを決める
- [ ] **まだ載せていない投稿・お問い合わせ**：Cloudflare D1 と手元の `private/` にある。個人の連絡先が入っていることがあるので、渡すか消すかを先に決める
- [ ] **チャント**：作者（宮崎ブーゲンビリーバー）への敬意と「歌詞は載せない」の約束を引き継ぐ（`docs/chants.md`）
- [ ] **コードの権利**：サイトのコード・文章・絵にはライセンスを付けていない（`LICENSE` なし）。譲るのか、使うことを許すのかを文書で決める

## 2. 引き継ぐアカウントと設定

| もの | 使いみち | 手がかり |
|---|---|---|
| GitHub の Organization `tegestats` | コード・公開（GitHub Pages・Actions） | `.github/workflows/deploy.yml` |
| ドメイン `tegestats.com` | 公開先の住所。登録した会社の名義も変える | `docs/publish.md`「GitHub Pages と独自ドメインのはじめの設定」 |
| Cloudflare（`tegestats.workers.dev`） | 投稿の受付（Workers）・データベース（D1）・ボット対策（Turnstile）・アクセス解析・テスト用サイト（Pages） | `worker/README.md`・`docs/test-site.md` |
| Discord のウェブフック | 投稿が届いたときの知らせ | `worker/README.md` |
| Google Search Console・Bing Webmaster Tools（登録していれば） | 検索での見え方 | `docs/publish.md` |

Cloudflare のアカウントを替えるときは、Worker と D1 を作り直し、次の値を新しいものにする。

- `worker/wrangler.toml` の `database_id`・`ALLOWED_ORIGIN`
- `src/config/site.js` の `spots.api`・`spots.turnstileSiteKey`・`cfBeacon`
- `package.json` の `deploy:test`（テスト用サイトの名前）

ドメインも替えるときは、ほかにも直す所がある（`docs/publish.md`「公開URLが決まったら」）。

秘密の値は、受け取った側で**作り直す**（前の値は渡さない）。

| 名前 | 使う所 |
|---|---|
| `TURNSTILE_SECRET` | `worker/`・`worker-card/` |
| `IP_HASH_SECRET` | `worker/`・`worker-card/`（長いランダムな文字列）。**入れ忘れても止まらず、弱い鍵で動いてしまう**ので、必ず入れる |
| `DISCORD_WEBHOOK` | `worker/`・`worker-card/`（なくても動く） |
| `TEST_SITE_PASSWORD` | テスト用サイト（`test-site/`） |
| カードの控えの鍵ファイル | 控えを取るパソコン（`tools/card_backup.mjs`。場所は `CARD_BACKUP_KEY` で変えられる） |

- GitHub Actions に登録する秘密の値は `QUIZ_KEY` だけ（クイズの問題を開く鍵。`docs/quiz.md`）。
- クイズの問題は暗号（`src/quiz/vault.enc`）で入っている。開く鍵は運営の PC の `~/.tegesta/quiz.key`。これだけは作り直すと開けなくなるので、引き継ぐときに直接渡す。
- Turnstile のサイトキー・アクセス解析のトークン（`src/config/site.js`）と、IndexNow の鍵（`public/` と `.github/workflows/deploy.yml`）は、公開してよい値。持ち主のアカウントにひもづくので、これも入れかえる。

はじめて自分のアカウントで動かす順番：

1. データの許可・権利を確かめる（上の 1）
2. Cloudflare で受付を用意する（`worker/README.md` の 1〜5。ドメインを替えるなら `ALLOWED_ORIGIN` も）
3. `src/config/site.js` などの値を入れかえ、`npm test` と `npm run build` を通す
4. テスト用サイトを用意して確かめる（`docs/test-site.md`）
5. GitHub Pages とドメインを設定し、`main` に push する（`docs/publish.md`）
6. 本番で、投稿・予想・ハートを1つずつ試す

ふだんの公開の順番：サイトは `main` に push すると出るが、投稿の受付（`worker/`）は別に、手で `wrangler deploy` する。受付の入口を足したときは、**先に Worker を出してから**サイトを push する。

## 3. 公式のサイトにするときに見直す所

いまのコードは「非公式」を前提にしている。

- 「非公式サポーターサイト」の表記：`src/layouts/Base.astro`（ヘッダー・フッター）、`src/pages/about.astro`、`src/lib/seo.js`、`src/pages/llms.txt.ts`、`src/lib/shareimg.js`・`src/lib/og.js`（画像の中の文字）、`src/i18n/`（英語）。漏れは `git grep 非公式` で探す
- 運営者名・連絡先・運営の方針：`src/pages/about.astro`・`src/pages/contact.astro`
- 使っていないもの：選手の写真とエンブレム（非公式なので使わないと決めた）。公式なら使うかを決め直す
- ハッシュタグ：`src/config/site.js` の `hashtags`

## 4. 渡すものに入れなくてよいもの

- `dashboard/`・`docs/dashboard.md`・`tools/minify_dash.py`：個人のダッシュボードの控え
- `docs/token-saving.md`・`.claude/`：Claude Code で作業するときの設定（`CLAUDE.md` はサイトのルールが書いてあるので残す）
- `src/quiz/`・`docs/quiz.md`（クイズ）：開発中の機能。渡すかどうかを決める
- テゲサポカード（`src/card/`・`worker-card/`・`docs/card.md`）：預かったカードのデータベース（`tegesta-card-db`）をどうするかを決める。ドメインを替えると、顔認証の鍵は使えなくなる

## 5. 受け取った人が最初にすること

1. `npm ci` → `npm test` → `npm run build` が通ることを確かめる（README の「動かし方」）
2. `npm run preview` で、全ページが見られることを確かめる
3. 上の 2 の値を入れかえて、テスト用サイトで投稿・予想・ハートが届くことを確かめる
4. `docs/update-match.md` を見ながら、1試合分の更新をやってみる

## 6. 知っておくと困らないこと

- **シーズンが変わったら**：`src/config/categories.js`（相手のカテゴリ）・`src/config/clubs.js`（J2 のクラブ）・`src/lib/calcs/season.js`（祝日の一覧）・`src/config/site.js` を見直す。`2026/27` と直接書いてある所もあるので、`git grep "2026/27"` で探す
- **背番号の絵を作り直すとき**だけ、Python 3 と Pillow が要る（`tools/jersey_numbers.py`・`tools/jersey_mask.py`）
- **カードのシャツの元の絵を変えるとき**だけ、`sharp` と `@shuding/opentype.js` が要る（`tools/card_shirt.mjs`。`package.json` には書いていない）
- **届いた投稿**の扱い：`docs/spots.md`・`docs/suki.md`・`docs/wants.md`。リンク・掲載をやめる依頼・お問い合わせは `worker/README.md`
