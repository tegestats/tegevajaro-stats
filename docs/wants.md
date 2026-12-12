# ほしい機能（テゲスタ！にあったらうれしい機能）の受付

- 「テゲスタ！への連絡」の「ほしい機能」（`contact/#want`、`src/components/WantForm.astro`）から、**匿名・本文だけ**（5〜400字）を受け付ける。サイトには載せない（運営が読むだけ）。
- 入口：ページ下の「テゲスタ！に教えてください」・メニューの「テゲスタ！に教えて」のボタン、ランキングの下の問いかけ、トップの「みんなでつくる」のお題（4週に1回）。
- 受付は Worker の `POST /api/want` → D1 の `want_submissions`。連投対策はほかの受付と同じ（Turnstile・同じ回線から1日10件・同じ日の同じ内容は1回）。
- **届くと Discord に本文が通知される**（秘密の値 `DISCORD_WEBHOOK`。ほかの受付と同じチャンネル）。
- 通知を見逃したときは `npm run wants:pull`（全件を日時つきで1行ずつ表示。`private/wants-inbox.json` にも保存）。

## はじめて使う前に（1回だけ・本人が Mac で）
```sh
cd ~/Documents/tegevajaro-stats/worker && npx wrangler@4.150.0 d1 execute tegesta-spots --remote --command "CREATE TABLE IF NOT EXISTS want_submissions (id INTEGER PRIMARY KEY AUTOINCREMENT, created_at TEXT NOT NULL, body TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending')" && npx wrangler@4.150.0 deploy && cd .. && git push
```
Worker を先に公開してから、サイトを push する（逆だと、しばらく送信がエラーになる）。
