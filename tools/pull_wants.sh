#!/bin/sh
# ほしい機能（匿名・本文だけ）を手元に取り出して、日時と本文を1行ずつ出す。保存先は公開しない private/（Discord の通知を見逃したとき用）
# 事前に：cd worker && npx wrangler@4.150.0 login
set -e
mkdir -p private
cd worker
npx --yes wrangler@4.150.0 d1 execute tegesta-spots --remote --json \
  --command "SELECT id, strftime('%Y-%m-%d %H:%M', created_at, '+9 hours') AS at, body FROM want_submissions ORDER BY id" > ../private/wants-inbox.json
cd ..
node -e "const r=JSON.parse(require('fs').readFileSync('private/wants-inbox.json','utf8'))[0]?.results||[];if(!r.length)console.log('まだ届いていません');for(const x of r)console.log('#'+x.id+' '+x.at+'｜'+x.body.replace(/\r?\n/g,'⏎'))"
