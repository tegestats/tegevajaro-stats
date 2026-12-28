# スマホだけで更新する（Mac なし・クラウドの Claude Code）

GitHub にあるファイルだけで済む更新は、Mac につながなくてもよい。クラウドの Claude Code がリポジトリのコピーで直し、本人が GitHub でマージすると公開される。

| Mac なしでできる | Mac につないで行う |
|---|---|
| 文言の直し・更新履歴・選手データ・日程の修正 | 投稿の取りこみ（スポット・リンク・てげ好き・要望・掲載をやめる依頼・問い合わせ）→ Cloudflare のログインが要る |
| 試合後の更新（`docs/update-match.md`） | テスト用サイトに送る（`npm run deploy:test`）→ 同じ |
| | `worker/`・`worker-card/` を出す、テゲサポカードの控え・管理 → 同じ・鍵が Mac にある |
| | クイズの問題の直し → 答えの鍵が Mac にある（`docs/quiz.md`） |
| | 新しいページや大きな見た目の変更（先にテスト用サイトで確認するため） |

右の作業を頼まれたら、「Mac につないでください」と伝える。**Cloudflare のログインや鍵をクラウドに置かない。**

## はじめの1回だけ（本人。パソコンのブラウザの claude.ai/code がおすすめ）
1. Claude Code に GitHub をつなぎ、`tegestats/tegevajaro-stats` を選べるようにする。
2. 環境（クラウドの設定）の「Network access」を Limited にし、「Allowed domains」に次の2つを1行ずつ足す。「Allow package managers」はオンのまま。
   - `www.jleague.jp`（試合の記録・順位）
   - `www.youtube.com`（ハイライト動画のチャンネルを確かめる）

## 毎回（本人）
1. スマホの Claude アプリの「Code」で、このリポジトリの `main` を選び、「第23節を反映して」のように頼む。
2. できた PR（変更の確認ページ）を GitHub で開き、よければマージする。数分で tegestats.com に出る。
3. 次に Mac や Windows で作業するときは、先に `git pull` する。

## Claude の進め方
1. 作業用のブランチで `npm ci` → 直す → `npm test`・`npm run build`・`npm run i18n:check` を通す → コミット → push → PR を作る。`main` に直接 push しない・マージもしない（本人が見てから公開するため）。
2. PR には、変えた内容と、確かめられなかったこと（動画が見つからない、順位が暫定など）を書く。
3. `private/` は git に入らないので、クラウドで作った記録はセッションが終わると消える。必要な中身は CSV に入っているので問題ない。
4. 公式のページにつながらないときは、記録を推測で書かない。上の「Network access」の設定を本人に伝えて止まる。

## クラウドで確かめたこと（2026-12-29・第22節で試した）
- **できた**：`npm ci`、`node tools/fetch_match.mjs 22`（公式の試合ページ・日程・順位表につながり、記録を取れた）、YouTube の oembed（第22節の動画の `title` と `author_name` が返った）、`npm test`、`npm run build`、`npm run i18n:check`、push と PR 作り。
- `npm test` は、クイズの2件だけスキップになる（答えの鍵がクラウドにないため。失敗ではない）。
- `npm run build` の途中で `tegesta-spots.tegestats.workers.dev`（ハート・いいね！の数）につながらないと出るが、ビルドは通る。公開用の組み立ては GitHub Actions が別に行うので、許可を足さなくてよい。

## まだ確かめていないこと
- **DAZN Japan のハイライト動画を、クラウドで自分で見つけること**：第22節で試したら、WebSearch でも、YouTube の検索結果ページ（`curl` で取った1回目の分）でも、DAZN Japan の動画は出なかった（クラブ公式などの別の動画だけ）。見つからないときは `--video` を付けずに進めるか、本人に動画の URL を教えてもらい、oembed で確かめる。
- `node tools/apply_match.mjs` での書き込みから、試合後の更新を最後まで通すこと（今回はデータを変えていない）。
- 本人が PR をマージして、公開されるまでの流れ。
