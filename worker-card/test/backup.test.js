// 控え：暗号にして戻せる・鍵ちがいや書きかえは開けない・28日より古いものだけ消す
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { seal, unseal, tryRestore, oldOnes } from '../../tools/card_backup.mjs';
test('控えを暗号にして、空のデータベースに戻す', () => {
  const key = crypto.randomBytes(32),
    sql =
      fs.readFileSync('worker-card/schema.sql', 'utf8') +
      "INSERT INTO cards (id, data, rid, created_day, used_day) VALUES ('a', '{\"name\":\"テゲ太\"}', 'r', '', '');",
    box = seal(Buffer.from(sql), key);
  assert.ok(!box.toString().includes('テゲ太'));
  assert.deepEqual(tryRestore(unseal(box, key).toString()), { cards: 1, friends: 0, keys: 0 });
  assert.throws(() => unseal(box, crypto.randomBytes(32)));
  box[box.length - 1] ^= 1;
  assert.throws(() => unseal(box, key));
});
test('28日より古い控えだけを消す', () => {
  assert.deepEqual(
    oldOnes(['card-2026-11-01.enc', 'card-2026-11-29.enc', 'card-2026-12-27.enc', 'memo.txt'], '2026-12-27'),
    ['card-2026-11-01.enc'],
  );
});
