# テゲスタ！ テゲバのスタッツ

テゲバジャーロ宮崎（J2 2026/27）の公開データから作った、テゲサポのための**非公式サポーターサイト**です。クラブ・Jリーグとは関係ありません。広告・収益化はしていません。

- 公開先：https://tegestats.com/（GitHub Pages・独自ドメイン。リポジトリは tegestats/tegevajaro-stats）
- 作り：Astro（静的サイト）＋ GitHub Pages
- 出典：Jリーグ公式サイト／Football LAB（©DataStadium Inc.）／各メディア

## 使い方

```sh
npm ci          # 部品を入れる（Node.js の版は .nvmrc）
npm test        # 数字の検算
npm run dev     # 手元で確認（http://localhost:4321/）
npm run build   # dist/ に出力（ポスト用画像も生成）
npm run preview # ビルド結果を確認（CSP もここで効く）
```

- はじめて見る人は [docs/handover.md](docs/handover.md)（全体の作り・公開の手順・使っているサービス・データの許可）
- 更新手順や守るルールは [CLAUDE.md](CLAUDE.md)、くわしい手順は [docs/](docs/)

## ライセンス
- フォント：Noto Sans JP・Anton・Saira Semi Condensed・Oswald（どれも SIL Open Font License 1.1。全文は `src/assets/fonts/` と `tools/assets/` の `*OFL.txt`）
- みやざき情報の地図：国土数値情報（行政区域データ）（国土交通省）を加工
- 試合・選手のデータの権利は各出典元にあります。
