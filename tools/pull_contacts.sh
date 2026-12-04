#!/bin/sh
# お問い合わせ（裏にたまったもの）を手元に取り出す。公開しないフォルダ private/ に保存する
# 事前に：cd worker && npx wrangler@4.150.0 login
set -e
mkdir -p private
cd worker
npx --yes wrangler@4.150.0 d1 execute tegesta-spots --remote --json \
  --command "SELECT id, strftime('%Y-%m-%d %H:%M', created_at, '+9 hours') AS jst, kind, org, reply, body, status FROM contact_requests ORDER BY id" > ../private/contacts-inbox.json
echo "private/contacts-inbox.json に保存しました（$(date '+%Y-%m-%d %H:%M')）"
