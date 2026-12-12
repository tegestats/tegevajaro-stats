# ほしい！（テゲスタ！にほしいもの）の受付と掲載

## ねらい
テゲサポに「こんなランキング・ページがほしい」をたくさん送ってもらう。そのために：
- 送るのはひとことでOK（必須は本文だけ。種類は4つのボタン、名前は任意）。送ったあとも名前は残り、続けて送れる。
- 届いた声はボード（/hoshii/）に載り、ほかの人が「わたしもほしい！」を押せる（読むだけの人も参加できる）。
- できたものは「できた！」に、送ってくれた人の名前つきで並べる（声が形になるのが見えると、また送りたくなる）。
- 入口：メニューの「ほしい！」、ページ下の「テゲスタ！に教えてください」、教えて！の #want、ランキングの下の問いかけ（種類はランキングを選んだ状態）、トップの「みんなでつくる」（数と、4週に1回のお題）。

## 流れ
1. テゲサポが /hoshii/ の「ほしいものを送る」か、教えて！の #want から送る（どちらも `src/components/WantForm.astro`）。
   受付は Worker の `POST /api/want` → D1 の `want_submissions`（公開しない受け箱）。届くと Discord に知らせる。
2. 取り出す（本人が Mac で）：`npm run wants:pull` → `private/wants-inbox.json`（Git には入らない）。まだ載せていない声だけが1行ずつ表示される。
3. Claude が1行表示だけを読み、1件ずつ「載せる（題名）／ほかの声とまとめる／外す」を短く出す。
4. OK が出たら `src/data/wants.json` に足してコミット。

## 載せる形（src/data/wants.json）
```json
{ "id": "w12", "date": "2026-12-12", "kind": "ランキング", "title": "雨の日に強い男ランキング", "nickname": "テゲ太郎", "status": "idea" }
```
- id は `w` ＋ D1 の id（いいね！の数もこの id で数える。あとから変えない）。テゲスタ！から出す案は `"by": "tegesta"` を付け、id は `w9001` から。
- title は、届いた本文をこちらで短くまとめた題名（40字まで）。本文はそのまま載せない。ランキングは「〇〇な男」「〇〇王」の形にすると、そのまま称号になる。
- 同じような声が複数届いたら1件にまとめ、いちばん早い声の id を使う（名前は最初の人）。
- status：`idea`（考え中）→ `making`（つくってます）→ `done`（できた！）。done にするときは `"done": "YYYY-MM-DD"` と `"path": "ranking/"`（できたものの場所）を入れる。
- reply（任意）：テゲスタ！からのひとこと（例：「シーズン後半に作ります」）。
- 形は `npm test`（tests/wants.test.js）で確かめる。

## 載せない・まとめるもの
- テゲスタ！の決まりに合わないもの（ネガティブなデータ・写真やエンブレム・広告・公式と間違われるもの）。
- 悪口・個人の情報・宣伝。
- 載せなかった声も読む。D1 に印を付けるとき：
  `cd worker && npx wrangler@4.150.0 d1 execute tegesta-spots --remote --command "UPDATE want_submissions SET status='approved' WHERE id IN (1,2)"`（外したものは `rejected`）

## はじめて使う前に（1回だけ・本人が Mac で）
```sh
cd worker
npx wrangler@4.150.0 d1 execute tegesta-spots --remote --command "CREATE TABLE IF NOT EXISTS want_submissions (id INTEGER PRIMARY KEY AUTOINCREMENT, created_at TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'その他', nickname TEXT NOT NULL DEFAULT '', body TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending')"
npx wrangler@4.150.0 deploy
```
Worker を先に公開してから、サイトを push する（逆だと、しばらく送信がエラーになる）。テスト用の Worker を使っているときは、そちらにも同じ表を作る。
