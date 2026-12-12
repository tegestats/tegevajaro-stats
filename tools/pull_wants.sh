#!/bin/sh
# ほしい！（テゲスタ！にほしいもの。裏にたまった声）を手元に取り出す。公開しないフォルダ private/ に保存する
# date・time は送信ボタンが押された日時を日本時間にしたもの（created_at は UTC のまま残す）
# 事前に：cd worker && npx wrangler@4.150.0 login
set -e
mkdir -p private
cd worker
npx --yes wrangler@4.150.0 d1 execute tegesta-spots --remote --json \
  --command "SELECT id, created_at, strftime('%Y-%m-%d', created_at, '+9 hours') AS date, strftime('%H:%M', created_at, '+9 hours') AS time, kind, nickname, body, status FROM want_submissions ORDER BY id" > ../private/wants-inbox.json
echo "private/wants-inbox.json に保存しました（$(date '+%Y-%m-%d %H:%M')）"
