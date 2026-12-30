# テゲスタ！ テゲバのスタッツ

テゲバジャーロ宮崎（J2 2026/27）の公開データから作った、テゲサポのための**非公式サポーターサイト**です。クラブ・Jリーグとは関係ありません。広告・収益化はしていません。

- 公開先：https://tegestats.com/
- リポジトリ：`tegestats/tegevajaro-stats`（`main` に push すると GitHub Actions が GitHub Pages に公開。毎日 0:05 にも作り直す）
- 出典：Jリーグ公式サイト／Football LAB（©DataStadium Inc.）／各メディア

## 動かし方

Node.js 22.12 以上が必要です（版は `.nvmrc`）。

```sh
npm ci            # 部品を入れる（はじめの1回）
npm run dev       # 作りながら見る（http://localhost:4321/）
npm test          # 計算・受付・表示のきまりのテスト
npm run build     # dist/ に出力（ポスト用の画像もここで作る。はじめの1回は数分かかる）
npm run preview   # ビルドしたものを見る（本番と同じ CSP がここで効く）
npm run format    # コードの書き方をそろえる（対象外は .prettierignore）
```

コミットの前に `npm test` と `npm run build` を通します。

## しくみ

```
src/data/ の CSV ─→ src/lib/calcs.js（計算）─→ src/lib/data.js（まとめ）─→ src/pages/（ページ）─→ dist/
                                                                                    ↑
投稿・予想・ハート ─→ worker/（Cloudflare Workers + D1）─→ 運営が確認して src/data/ に載せる
```

ページはすべて、ビルドのときに作る静的な HTML です。サーバーで動くのは、投稿・予想・ハートの受付（`worker/`）だけです。

| 場所 | 中身 |
|---|---|
| `src/data/` | データ（CSV・JSON）。数字はすべてここから計算する |
| `src/lib/` | 計算と文づくり。`calcs.js`（計算の入口）、`calcs/`（計算の中身）、`meta.js`（ランキングの題名・説明） |
| `src/pages/` | ページ。1ファイルが1つの URL |
| `src/components/` | ページの部品 |
| `src/layouts/Base.astro` | 全ページ共通の枠（ヘッダー・メニュー・フッター） |
| `src/scripts/` | ブラウザで動くプログラム。`site.js` は全ページ、ほかはページごと |
| `src/config/` | 設定。`site.js`（サイト全体・データの時点）、`nav.js`（メニュー）、`inline.js`（表示の前に動かす小さなスクリプト） |
| `src/styles/` | 見た目。`global.css` から `global/` の17ファイルを順に読む |
| `src/i18n/` | 英語表示の辞書 |
| `worker/` | 投稿・予想・ハートの受付（Cloudflare Workers） |
| `src/card/`・`worker-card/`・`src/quiz/` | テゲサポカード（`docs/card.md`）とクイズ（`docs/quiz.md`） |
| `tools/` | 試合後の更新・投稿の取り出しなどの道具 |
| `integrations/` | ビルドの途中で動く処理（日本語の改行・ファイル名） |
| `tests/` | テスト |
| `test-site/` | テスト用サイトのパスワード |
| `dashboard/` | 別に作ったダッシュボード版の控え（このサイトのビルドには使わない） |

## 説明書

- はじめに読む：[サイトのルール（CLAUDE.md）](CLAUDE.md)・[ファイルのくわしい説明](docs/structure.md)
- 試合のあとの更新：[docs/update-match.md](docs/update-match.md)、スマホだけで更新：[docs/phone.md](docs/phone.md)、選手の加入・退団：[docs/roster.md](docs/roster.md)、ランキングを足す：[docs/ranking.md](docs/ranking.md)
- 見た目を直す：[docs/design-rules.md](docs/design-rules.md)、英語：[docs/i18n.md](docs/i18n.md)
- 受付のしくみ：[worker/README.md](worker/README.md)、安全のきまり：[docs/security.md](docs/security.md)
- 公開・ドメインの設定：[docs/publish.md](docs/publish.md)、運営を引き渡すとき：[docs/handover.md](docs/handover.md)

## 権利

- 字体：Noto Sans JP・Anton・Saira Semi Condensed・Oswald（どれも SIL Open Font License 1.1。全文は `src/assets/fonts/` と `tools/assets/` の `*OFL.txt`）
- みやざき情報の地図：国土数値情報（行政区域データ）（国土交通省）を加工
- 試合・選手のデータの権利は、各出典元にあります。
- このリポジトリのコードには、まだライセンスを付けていません。
