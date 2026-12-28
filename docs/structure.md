# ファイルの構成（くわしい説明）

はじめての人は、先に [README](../README.md) の「しくみ」の表を見る。ここには、ファイルごとの細かいきまりと、そうした理由を書く。

## 構成
- `src/data/*.csv` … データ（唯一の元データ）
- `src/lib/calcs.js` … ランキング・話題の計算の入口（純粋関数）。中身は `src/lib/calcs/`：`profiles.js`（選手のプロフィール）・`records.js`（個人のランキング）・`topics.js`（チームの記録と今季の話題）・`season.js`（手で書きかえる値：Football LAB のデータが何節までか・祝日）
- `src/styles/global.css` … 全ページの見た目の入口。中身は `src/styles/global/` に話題ごとに分けてある。**読み込む順番を変えない**（後ろのファイルが前の指定を上書きしている）。ほかの文書に「`global.css` の〇〇」とあるときは、`grep -rn 〇〇 src/styles/global/` で探す
- コードの書き方 … `npm run format`（Prettier）でそろえる。ページの本文（`.astro`）と CSS は対象外（理由は `.prettierignore`）
- `src/lib/meta.js` … ランキングの定義（タイトル・応援のひとこと・説明・出典）、アイコン、称号キャラ
- `src/lib/data.js` … CSV 読み込み → 計算 → ページへ。`getShareables()` がポストできるもの（トピック・ランキング・背景）
- `src/lib/bday.js` … 誕生日のお祝い（ページ上の「お誕生日おめでとう！」・「もうすぐ誕生日」`src/components/BdaySoon.astro`）。ビルド時（毎日 0:05 日本時間）とブラウザで同じ HTML を作り、ブラウザの今日がビルドの日と違うときだけ site.js が作り直す（あとから枠が出て画面がずれる・ちらつくのを防ぐ）。マスコットは `SITE.mascots`（年齢なし）
- `tools/postcards.mjs`（`npm run build` の最後に動く）… そのほかの「Xでポスト」（試合・シーズン・対戦成績・選手・てげ好き・更新履歴・直近5試合・誕生日・予想のお誘いなど）もリンクカードにする。ビルドのとき `xIntent` がリンクに元の文（`_t`）と時点（`_a`）を付けておき、このスクリプトが dist の HTML からそれを読んで、白地のカード画像 `/share/p-〇〇.jpg`（`postCardTree`：1行目が見出し、残りの行を「／」で分けて本文）と受け口 `/s/p-〇〇/` を作り、リンクを「1行目＋ハッシュタグ」とカードの URL に置き換える（〇〇は文・時点・行き先から作る名前）。「同じ誕生日」（ブラウザで作るポスト）は誕生日ごとに `/s/b-1218/`。スタメン予想だけは画像を添付するポストのまま。GitHub Actions は画像を `actions/cache` で使い回す（7日使われなかった画像は消す）。カードを作れなかったポストは普通のポスト（カードなし）に戻し、サイトの公開は止めない。カードの字はどれも中央揃えで、改行は文節（BudouX）・「／・」・日付や数字の前後の空白でだけ行う
- `src/lib/cards.js` ＋ `src/lib/shareimg.js`（`cardTree`）＋ `src/pages/share/[slug].jpg.ts` ＋ `src/pages/s/[slug].astro` … X のリンクカードでのポスト（注目トピック・ランキング・スコア予想）。ボタンを押すと文は短く（見出し1行＋ハッシュタグ）、URL は受け口 `/s/〇〇/`（t-〇〇・r-〇〇・y-節-得点-失点）。受け口は og:image に `/share/〇〇.jpg`（1200×630）を持ち、開いた人はすぐ元の場所へ移る（noindex）。画像は添付しない（添付するとリンクカードが出ない）。画像の名前は注目トピック・ランキングだけ節入り（`t-〇〇-21`。X が前の節のサムネイルを覚えていても新しく出るように。節なしの受け口も残す）。画像は Satori + resvg でビルド時に生成。白地に左上のロゴ（ページごとのサムネイル og/p-〇〇.png と同じ雰囲気。1枚 約60KB と軽い）。布の背景 `src/assets/share/bg.jpg` は縦長の `shareTree` だけで使う。真ん中の大きな数字は本人が用意した字の画像 `src/assets/share/digits/`（横÷縦の比は `DIGIT_RATIO`）。右上に種類とラベル、下のまんなかにサイトの説明・時点・データ元。字体は Noto Sans JP・Anton・Saira Semi Condensed（`src/assets/fonts`、OFL）。縦長（1080×1440）の `shareTree` も残っている（今は使っていない）
- `src/scripts/postimage.js` … 指で操作する端末か（`touch`）。スタメン予想の「画像でポスト」で使う
- 軽く表示するための決まり：話題（`.share`）・ランキング（`.card.rec`）のカードは `content-visibility: auto`（画面の外は配置を計算しない）。#リンクで来たときは site.js の reveal が `.cv-all` でいったん全部を配置してから止める。カードを増やすときもこの2つのクラスなら何もしなくてよい。JS で大きさを測るときは「全部測ってから、まとめて書く」（交互にしない）
- `src/lib/og.js` … リンクのサムネイル画像（1200×630 PNG、テゲスタ！のロゴ。全ページ共通の `/og/site.png`）を Satori + resvg でビルド時に生成
- `dashboard/` … ダッシュボード版（Claude のダッシュボード）の中身の控え。公開版のビルドには使わない（`dashboard/README.md`）
- `integrations/stable-names.mjs` … ビルド後に `_astro/` の CSS・JS のファイル名から記号（.AbCd1234）を外し、ページの中の参照も書きかえる。公開のたびに名前が変わると、ブラウザに残った古いページ（GitHub Pages は10分ほど覚える・先読み）が消えたファイルを探してデザインなしになるため
- `src/pages/updates.astro` … 更新履歴（フッターの「更新履歴」から）。中身は `src/data/updates.json`（日付ごとの項目と関係するページ）、ポスト文は `src/lib/updates.js`
- `src/pages/schedule.astro` … メニューの「日程」。「残り〇試合（ホーム〇・アウェイ〇）」は、シーズンの全日程が `fixtures.csv` に入って `site.js` の `fixturesAll` を true にしたときだけ出す。`fixtures.csv` のうち結果がまだ入っていない試合を月ごとに並べ、相手クラブの公式サイト・会場・今季の前回の対戦を添える。下に「カレンダーに追加」（webcal:// で `/schedule.ics` を購読。iPhone・Mac）と「ファイルで取り込む（.ics）」。カレンダーのファイルは `src/pages/schedule.ics.ts`・`src/lib/ics.js` が `fixtures.csv` から作る。試合の日が誕生日の選手がいれば「この日は〇〇選手の〇歳の誕生日！」（黄色の札）。日付が過ぎて結果が未反映の試合には「結果は更新待ち」（ブラウザで日本時間の今日とくらべる）
- `src/pages/` … 注目トピック（/）・ランキング・選手（`players.astro`：上から選手名鑑・同じ母校・ユース出身・チームデータ。選手名鑑は年齢・出身地もまとめた1つの画面（`src/components/Meikan.astro`：1人1行。検索・ポジションと出身地でしぼる・並べかえ）。前の `/roots/` は `/players/` へ移す）・ハイライト（`goals.astro`：試合ごとのハイライト・ゴール・スタメン図。スタメンの計算は `src/lib/lineups.js`。前の `/lineups/` は `/goals/` へ移す）、サムネイル画像 `/og/site.png`
- `public/logo-tegesta.svg` … サイトのロゴ（テゲスタ！の手描き文字をなぞった SVG）。ヘッダーとポスト用画像（白にして）で使う。`favicon.svg`・`apple-touch-icon.png` はロゴの「テ」
- `src/scripts/site.js` … 全ページで動く処理：メニュー・スクロール位置・誕生日（日本時間の今日から計算）と紙吹雪・次の試合の秒読み・アコーディオンと目次・吹き出し・選手名のリンク
- そのほかの `src/lib/`：`form.js`（直近5試合・今季の成績）・`nextmatch.js`（次の試合）・`flipboard.js`（めくり式の得点板）・`myxi.js`（スタメン予想）・`namesearch.js`（名前のリアルタイム検索）・`stagru.js`（スタグル）
- `src/pages/spots.astro` … メニューの「みやざき情報」（オレンジ色の項目）のページ。上にアプリコットの面の「ようこそみやざきへ！」の手描き文字（`public/welcome-miyazaki.svg`。画像をなぞった SVG）と（あいさつ）。案内はアイコンつきのタイル（ボタンはピンクの枠つき）。アウェイから来た人向けのあいさつ、いちばん下に「アウェイからお越しのみなさんへ」（スタジアム＝Google マップ・アクセス・スタグル・観戦ルール・来場案内）。飛行機・電車・車・駐車場・スタグル・観戦ルール・来場案内の中身はこのサイトに書かず、すべてクラブ公式のページ（アクセス https://www.tegevajaro.com/club/stadium/access ・観戦ガイド・お知らせ）へ案内する。その下に載せたおすすめスポット（スタジアムから近い順の一覧）と、投稿フォーム（`#post`、`src/components/SpotForm.astro`）。おすすめスポットは、ふだんは「名前・スタジアムからの距離・開く印・ハート」の1行だけ（押すと、ひとこと・リンクが開く。`#spot-〇〇` で来たら開いておく）。押すと Google マップが開き、いちご宮崎新富サッカー場からの直線距離を出す（位置は `src/lib/util.js` の `STADIUM`）。載せるのは `src/data/spots.csv` だけ
- `worker/` … おすすめスポットの投稿受付（Cloudflare Workers + D1 + Turnstile）。準備の手順は `worker/README.md`
- `src/lib/history.js` … ランキングの変動（前の節とくらべた ↑↓・NEW、首位浮上）。順位の記録は `src/data/rank_history.json`（`tools/rank_snapshot.mjs`）。第12節の分は節ごとのデータから作り直したもので、アシスト・シュート・Football LAB など節ごとにわからない値を使う記録は入っていない（その記録は第14節から動きが出る）
- `src/lib/milestones.js` … 記録まであと少し（今季のゴール・アシスト・出場・先発・出場時間・連続ゴール・全試合出場、チームの得点・勝利・勝ち点・負けなしが区切りに近い／前の節で届いた）。キャリア通算はデータがないので扱わない。トップの「記録まであと少し」
- `worker-card/`・`src/card/`・`src/lib/cardcore.js`・`cardsign.js`・`cardtext.js`・`cardnames.js`・`carddays.js` … テゲサポカード（テスト用サイトだけ。`docs/card.md`）。**`src/lib/cards.js` は別物**で、本番で使う X のリンクカード。投稿受付とは別の Worker とデータベース
- `tests/` … 検算テスト（Node 標準のテストランナー）。`worker/test/` も `npm test` で動く

## アコーディオン（大項目の開け閉め）
- 部品は `src/components/Acc.astro`（`id`・`title`・`icon`・`count`・`open`）。開け閉めは同じタブの間だけ覚え、`#id` や中の要素へのリンクで自動で開く（`src/scripts/site.js` のおわり）。
- 「すべて閉じる」ボタン（`src/layouts/Base.astro` の `.close-all`）：ページを1画面ぶん以上スクロールして、開いているまとまりがあるときだけ右下（スマホは下のメニューの上）に出る。押すと main の中の開いている details（中の小さいまとまりも）をまとめて閉じ、いま見ていたまとまりの見出しを画面の上に戻す（`site.js`）
- 大項目：注目トピック＝今季の話題・記録まであと少し／ランキング＝ゴール・出場・貢献・プレー・トリビア・歴代／選手＝選手名鑑・同じ母校・ユース出身・チームデータ／ハイライト＝月ごと（絞り込むと該当のある月を開き、0試合の月は隠す）／みやざき情報＝おすすめスポット・アウェイからお越しのみなさんへ。**はじめはすべて開いておき**、閉じた状態はスクロール位置と同じく同じタブの間だけ覚える。見出しの右に「開く／閉じる」のボタン（文字と矢印）を出して、開け閉めできるとひと目でわかるようにする。
- 直近5試合・誕生日・首位浮上・順位の動きの説明・ハイライトの絞り込みは、たたまずに上に出す。ダッシュボード版も同じ（`accBox()` と `details.tg-acc`）。
- 選手名のリンク：表示された文字の中の選手名を、ブラウザで Jリーグ公式の選手ページへのリンクに包む（`src/lib/playerlinks.js`。名前→URL は Base.astro の `#pl-urls`、対象の場所は site.js の最後）。新しい場所に選手名を出したら、そこのセレクタを足す。ダッシュボード版は `linkPlayers`（描き直しのたびに包む）

- `src/pages/chants.astro` ＋ `src/data/chants.csv`：チャント（歌詞は載せない。くわしくは docs/chants.md）
- `src/data/cheers.csv` ＋ `src/lib/cheers.js`：ランキング・注目トピックの「応援のひとこと」（見出しの下の1行）を1日ごとに切りかえる。kind（r＝ランキング・t＝トピック）・id・text。1件10個ずつ。タイトル（称号）は変えない。同じ日はページ・ポスト文・画像で同じ文（日本時間の日付で回す）。CSV にない id（お天気・ゴールの時間割など、文が数字で変わるもの）は今の文のまま。決まり：全角18文字まで・前向き・誰も傷つけない・汚い言葉なし・カンマなし（テストで確かめる）。足すときは、画像用の字体（`src/assets/fonts/NotoSansJP-*.subset.ttf`）にない漢字を使っていないかも確かめる
- `src/pages/oshiete.astro`：「教えて！」（/oshiete/）。フォームは置かない案内板（みやざき・リンク・てげ好きの3枚のカード＝いまの件数と、そのページの下のフォームへのボタン）。メニューの「みんなでつくる」の最後に入れる。前の `#spot`・`#site`・`#suki`・`#want` で来たら新しい置き場所へ転送する。投稿フォームは載るページの下：みやざき `spots/#post`（`SpotForm.astro`）・リンク `links/#post`（`LinkForm.astro`）・てげ好き `tegesuki/#write`（動きは `src/scripts/postform.js`、ボット対策の共通部品は `src/scripts/ts.js`）。入り口：①`src/components/Ask.astro`（「ここで聞かれたら答えたくなる」場所に置く1行の問いかけ。topic は spot＝みやざき・site＝リンク・want＝テゲスタ！への連絡）②全ページのフッターの上のカード（「教えて！」ボタン1つ。教えて！・みやざき・リンク・てげ好き・連絡のページでは出さない）③トップの「みんなでつくる」
- `src/pages/contact.astro`：「テゲスタ！への連絡」（/contact/）。ほしい機能（/api/want）・掲載をやめる依頼（/api/removal）・お問い合わせ（/api/contact）を上の切りかえで1つずつ出す（`#want`・`#removal`・`#contact`、`?item=s5` なら掲載をやめる依頼）。動きは `src/scripts/contactform.js`。`/removal/` は転送だけのページ。フッターとスマホのメニューの下からリンク
- `src/pages/links.astro` ＋ `src/data/links.csv`：リンク集（id・group・name・url・kana〔名前検索の読み〕。ひとことは、まちがいやすく中身も変わるので載せない）。公式はクラブ公式サイトのトップとパートナー・スポンサー一覧だけ、サポーター団体・サポーターのYouTubeを中心に。足すときは URL を開いて、テゲバのサポーターが発信しているか・今も動いているかを確かめてから

- 検索・AI 向け（AIO）：`src/lib/seo.js` が構造化データ（WebSite・WebPage〔dateModified=asOf〕・FAQPage・試合日程の SportsEvent・選手・リンク・スポット）と「よくある質問」を、サイトの数字だけから作る。`/llms.txt`（`src/pages/llms.txt.ts`）は AI 向けのサイト紹介。`/robots.txt` は検索・AI のクローラーを名前で許可。数字を変えたら（試合後の更新）自動で追従する。推測や外の情報は足さない
- 検索結果の説明（description）は、探す言葉に合わせて中身の先頭に具体的な答えを入れる（Search Console の 2026年11月のデータから）：トップ＝J2の順位、日程＝次の試合（日時・相手・ホーム／アウェイ・会場）、スタメン・ハイライト＝最新の試合のスタメンの形と得点ランキング1位、ランキング＝いくつかのランキングの1位、選手＝今季の人数。毎日のビルドで自動で変わる
- `src/pages/history.astro` ＋ `src/lib/clubhistory.js` … 歴史のページ（年表・シーズンごとの全試合と最終順位表・通算の記録）。過去の試合は `src/data/history_matches.csv`（id は Jリーグ公式の試合ページの `match/〇〇/年/番号`）・`history_goals.csv`（og=1 は相手のオウンゴール）、シーズンの順位は `history_seasons.csv`（出典を書く）、シーズンの最終順位表は `history_standings.csv`（Jリーグ公式データサイトの順位表。百年構想リーグは分けなしで pkw・pkl に PK勝・PK負）、対戦成績の相手の「いまのカテゴリ」は `src/config/categories.js`（シーズンが変わって昇格・降格があったら直す）。今季のリーグ戦は matches.csv・goals.csv からそのまま入る。PK戦は分けで数える。通算の記録は、はじめは全シーズンのすべての公式戦（リーグ戦以外も含める）。シーズン（全シーズン・各シーズン）と種類（すべて・リーグ戦・リーグ戦以外）を選ぶと、ブラウザが数えなおす（計算と表示は `src/lib/hsrecords.js` をビルドとブラウザで共用。試合の要点はページの `#hsData` に JSON で入れる）
- `src/lib/histtopics.js` … J参入（2021年）からの公式戦を使った話題とランキング。トップの「J参入からの話題」（この日のテゲバ・次の相手との通算成績・曜日と月の成績（勝ち点ペースが通算より良いときだけ出す）・負けたことのない相手・トリビア）、ランキングの「歴代」（J通算ゴール・ハットトリック。オウンゴールは数えない）。日程の各試合の「通算 〇勝〇分〇敗」も同じ対戦成績（`headToHead`）から出す。決まった過去の出来事・歴代の記録（この日のテゲバ・1試合の最多得点・いちばん多い観客）は `timeless` で「第〇節時点」を付けない（試合ごとに増える通算の数字には付ける）
- みんなのスコア予想：`src/components/Yosou.astro`（トップ・日程・/yosou/）＋`src/scripts/yosou.js`（＋−で選んで決定、みんなの予想の分布、前節の答え合わせ、締め切りまでの時間）。受け付ける試合とキックオフは `src/lib/yosou.js` → `/yosou.json`。受付は Worker の `/api/yosou`（`worker/README.md` の 8）。負け予想は選べない（UI は0〜6点、Worker は0〜9点まで受ける）。「わたしの予想」のポストはリンクカード（`src/lib/cards.js` の `yosouCards`。次の試合について、選べるスコアの分だけ受け口と画像をビルドで作る）。自分の予想はその端末の localStorage（`tg:yosou:日付`）にだけ覚える
- てげ好き（テゲバの好きなところ）：`src/pages/tegesuki.astro`（2ちゃんねる風のスレ。レス番号・表示件数（20/50/100）とページ送り・いいね！（Worker `/api/likes`）・言葉でリアルタイムに絞り込み・タグ・並べかえ・1件ずつ X でポスト・下に書き込みフォーム）＋ `src/lib/suki.js`（読み込み・タグの一覧・ポスト文）。声は `src/data/suki.json`（確認して整えたものだけ）。受付フォームは `src/components/SukiForm.astro`＋`src/scripts/sukiform.js`（お題のドロップダウン・試合の日のお題）で、スレの下（`#write`）だけに置く → Worker の `/api/suki`。掲載の流れと決まりは `docs/suki.md`。AI 向けに構造化データ（CollectionPage＋Comment）と llms.txt の「テゲサポの声」にも出す
- テスト用サイト：`npm run deploy:test` で test-tegesta.pages.dev に出す（`SITE.test`。パスワードつき＝`test-site/functions/_middleware.js`・帯・noindex・テスト用 Worker test-tegesta-api と D1 test-tegesta-db）。手順は `docs/test-site.md`

- `src/components/Minna.astro` … トップの「みんなでつくる」。いまのお題（試合の日と次の日は試合のお題、ホームゲームの1週間前からは宮崎のおすすめ、ほかは週ごとにてげ好きのお題）・新しく載った声とおすすめ（14日以内は「新着」）・これまでの数・教える入口。お題のボタンは `tegesuki/?odai=お題の名前#write` で、てげ好きのフォームにそのお題の書き出しが入る（`src/scripts/sukiform.js`）。メニューは後半の 予想・てげ好き・みやざき・リンク を「みんなでつくる」としてまとめる（PC は区切り線、スマホのメニューは見出し）

- 英語表示：ヘッダーの「EN／日本語」ボタン（`.lang-btn`）→ `src/scripts/i18n.js` がページの文を辞書（`/i18n/en.json` ← `src/i18n/*.json`・`src/lib/i18n-data.js`）で英語にする。型の作り方は `src/lib/i18n.js`、辞書にない文の一覧は `npm run i18n:check`（`tools/i18n_missing.mjs`）、確かめは `tests/i18n.test.js`。くわしくは `docs/i18n.md`

- ワクワクする動き：入口は `src/scripts/moves.js`（`data-move="名前"` の場所が画面に近づいたら、その動きのプログラムだけを読み込む。始めるボタンは `data-move-go`）。時間で進む動きのボタン（始める→スキップ→もう一度・連打よけ・「動きを減らす」設定）は `src/scripts/play.js`。動かすのは transform と opacity だけ
  - ゴール・リプレイ：`src/components/Replay.astro`（トップ）＋`src/lib/replay.js`（試合の選び方・約7秒の割りふり）＋`src/scripts/moves-replay.js`・`paper.js`（紙吹雪）。直近で勝った試合を `matches.csv`・`goals_all.csv` から自動で選ぶ。得点の記録がスコアと合わない試合は使わない。相手の得点は点と小さな印だけ
  - 声の打ち上げ：`src/components/Koe.astro`（トップの「みんなでつくる」・てげ好き）＋`src/lib/koe.js`（掲載済みの声だけを短くする）＋`src/scripts/moves-koe.js`。声は `/koe.json`（`src/pages/koe.json.ts`）に分け、近づいたときだけ読む。くわしくは `docs/suki.md`
  - 順位の山登り：`src/components/RankChart.astro`（トップの「J2順位の推移」の「道のりを見る」）＋`src/lib/climb.js`（最高順位・進み方）＋`src/scripts/moves-climb.js`。約5秒で線を描き、今季の最高順位に着いたら約1秒止まって「最高〇位！」。線を描くところだけ `stroke-dashoffset` を使う
  - つながるページ移動：ランキングの行の背番号（`RankCard` の `nos`）を押すと、選手ページの同じ背番号（カードの `#no-〇〇`）へ飛んでいくように移る。プログラムは `src/config/inline.js` の `PNO_EARLY`（ランキングと選手の `<head>`）。`view-transition-name` は押した1つにだけ付け、終わったら外す（同じ名前が2つあると動かない）。メニューで移ったときの位置合わせ（`NAV_EARLY`）とは別のしくみ
  - 試合日モード：`src/components/Matchday.astro`（トップ）＋`src/lib/matchday.js`（前日・当日・試合中・勝った翌日までの時間割。日程と結果の CSV から）＋`src/config/inline.js` の `MATCHDAY_EARLY`（開いたときに今の場面を選ぶ）＋`src/scripts/moves-matchday.js`（秒読み・勝った日の紙吹雪を1日1回）。引き分け・負け・結果がまだのときは何も出さない。テスト用サイトだけ、トップの URL に `?mode=before`・`day`・`live`・`win` を付けると各場面を見られる（本番のページには見本を入れないので効かない）
  - サイト全体の動き：`src/scripts/lively.js`＋`src/styles/lively.css`（Base.astro が全ページで読む）。①ページの切りかえ＝ページが横にスクロール（View Transitions。向きは `SWEEP_EARLY`、宣言は `VT_STYLE`。どちらも `src/config/inline.js`）②流れる帯 `src/components/Ticker.astro`（ランキングの1位を12個。選び方は `src/lib/ticker.js`、日ごとに入れかわる。位置は時計から決めるので、ページを移っても続きから動く）③押すとぷにっと沈んでハートがはじける（文の中のリンクは除く。上のメニューは次のページが出るまで沈んだままで、移った先の丸が `nav-press` でふくらんで戻る）④メニューのタイル・「?」・まとまりを開いたときの動き。帯の右はしのボタンで、いつも動くもの（②とアイコン）を止められる（localStorage の `tg:still`）。「動きを減らす」設定では動かさない
