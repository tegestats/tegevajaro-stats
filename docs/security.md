# セキュリティのきまり（リンク・外部読み込み・部品の追加・Worker・CSP・改行処理を触るときは必ず読む）

CLAUDE.md から移したもの。

- サーバー側のプログラム・データベース・フォームは置かない（静的ファイルのみ）。**例外は投稿受付（`worker/`。おすすめスポット・リンク・てげ好き・ほしい機能・掲載をやめる依頼・お問い合わせ・スコア予想・ハート）とテゲサポカード（`worker-card/`）だけ**で、GitHub Pages とは別の Cloudflare Workers に置く。投稿の中身を返す API は作らない（取り出しは `npm run spots:pull`）。投稿の連投対策は Turnstile 毎回必須・同じ回線から1日10件まで（`worker/wrangler.toml` の `IP_DAILY_LIMIT`）・同じ日の同じ内容は受けない。同じ Worker でおすすめスポットのハート（`/api/hearts`。ログインなし・同じ回線から同じスポットへは1日1回まで数える）も受ける。返すのは、多い順の並びとハートの数だけ。
- CSP は `astro.config.mjs` の `security.csp`。HTML に `style="..."` 属性やインラインのイベント属性を書かない（CSP で止まる）。幅や色はクラス（`w0`〜`w100`、`pos-GK` など）で指定する。
- 外部からは何も読み込まない（フォントも端末の標準フォント。Web フォントは使わない）。スクリプトの CDN は使わない（npm で入れてバンドルする）。例外：おすすめスポットのボット対策の Cloudflare Turnstile（スクリプトと iframe）と、アクセス解析の Cloudflare Web Analytics（Cookie を使わない。トークンは `src/config/site.js` の `cfBeacon`、CSP は `astro.config.mjs`）だけ。地図は外のサービスを埋め込まない。おすすめスポットの地図は、市町村の形（`src/data/miyazaki-map.json`。国土数値情報（行政区域データ）を加工。フッターの出典に書く）を自前の SVG で描く（`src/components/SpotMap.astro`）。くわしい場所は各スポットから Google マップを開く。
- 部品の追加は最小限に。`npm install --save-exact` で版を固定し、出て2週間以内の版は避ける。
- 部品の更新は Dependabot（`.github/dependabot.yml`、月1回・出て14日以上の版だけ）がプルリクエストで知らせる。公開のときの `npm audit` は critical だけで止め、high は記録だけ（直った版がない high で毎日の公開が止まらないように）。取り込む前に `npm test` と `npm run build` が通ることを確かめる。Node.js は LTS（`.nvmrc`）。
- 背番号の画像は 256色に減色した PNG（`tools/jersey_numbers.py`）。画像を足すときも軽くする。
- GitHub Actions の外部 Action は公式のみ、コミット SHA で固定する。
- 日本語の改行は「文（。！？／）→ 節（、：）→ 文節（BudouX）」の順に優先する（見出し・短い表示）。説明の段落（`p`・スポットのひとこと・吹き出しなど）は文ごとに改行せず続けて流し、文節の途中でだけ切らない。ページはビルド後に文・節を `<span class="ss">`（inline-block）で包み、文節の切れ目に `<wbr>` を入れる（`integrations/phrase-break.mjs`、CSS は `word-break: keep-all`）。
- 外部リンクには `rel="noopener noreferrer"`。リンク先 URL は `safeUrl` / `playerUrl` で Jリーグ・YouTube に限定する。例外：スタグルのページの最新節の案内（`stagruNewsUrl`。クラブ公式サイトの「スタジアムグルメ」の一覧）と、みやざき情報の案内だけ、クラブ公式サイト（tegevajaro.com）と Google マップ（スタジアム・おすすめスポット）へ固定のリンクを置く。ヘッダーの「次の試合」と日程ページのスタジアム名も Google マップへ（`venueMapUrl`。`fixtures.csv` の `venue` で検索する固定の形だけ）。相手チーム名は相手クラブの公式サイト（`src/config/clubs.js` に確かめて入れた https の URL だけ）、ヘッダーの「J2 〇位」は Jリーグ公式の J2 順位表へ。おすすめスポットの「公式サイト」ボタンは、確かめて `spots.csv` の `url` に入れた https の URL だけ（`siteUrl`）。テゲサポカードの X・Instagram は、本人が書いたアカウント名を点検し、`https://x.com/名前`・`https://www.instagram.com/名前/` の形だけで作る（`src/lib/cardtext.js` の `checkSns`・`snsUrl`。貼られた URL はそのまま使わない）。同じカードのWebサイト（1つだけ）は、行き先を決めない例外：`checkWeb` で、https・ふつうの英数字のドメイン・120文字までにしぼり、短縮URL・広告・LINE などの連絡先・ファイル・公式に似せたドメインを断る。押せるのは登録した「交換したカード」だけで、開く前にかならず行き先の全部を見せる（`main.js` の `webDialog`）。サイトの公開ページには出さない。
- クイズの出典のリンクは、公式（Jリーグ・JFA・クラブ公式）の https の URL だけ（`src/quiz/core.js` の `sourceUrl`）。問題の文は文字として出す（`innerHTML` は使わない）。

## テゲサポカード（`worker-card/`・`src/card/`。くわしくは `docs/card.md`）
- 誰のカードかは、必ずセッション（顔認証のあとに渡す合言葉）から決める。送られてきたカードの番号では決めない。合言葉はハッシュだけを保存する。
- 顔認証は、署名・使い捨てチャレンジ・ドメイン・本人確認の印を、毎回サーバーで確かめる（`webauthn.js`）。
- QR の中身は、読んだ側でも署名・長さ・使えない言葉を確かめ、画面には文字として出す（`innerHTML` は使わない）。秘密の鍵は QR にも、引き継ぎの URL にも入れない。
- 運営用の道具は、報告番号の1枚だけを見る。全員の名前や友達関係の一覧を出す機能は作らない。
- 控えは暗号にして `private/` に置く（git に入らない）。
