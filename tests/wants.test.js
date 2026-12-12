// ほしい！：サイトと受付（Worker）で種類がそろっているか・載せるデータの形
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { WANT_KINDS, WANT_EXAMPLES, WANT_STATUS, readWants } from '../src/lib/wants.js';
import { WANT_KINDS as WORKER_KINDS } from '../worker/src/validate.js';

test('種類はサイトと受付で同じ', () => {
  assert.deepEqual(WANT_KINDS, WORKER_KINDS);
  for (const k of WANT_KINDS) assert.ok(WANT_EXAMPLES[k], `${k} の例がある`);
});
test('wants.json は、読みこみで落ちる行がない（形のまちがいに気づけるように）', () => {
  const raw = JSON.parse(fs.readFileSync('src/data/wants.json', 'utf8'));
  assert.equal(readWants().length, raw.length);
  const ids = raw.map(r => r.id);
  assert.equal(new Set(ids).size, ids.length, 'id が重ならない');
  for (const r of raw) {
    assert.ok(r.status in WANT_STATUS);
    if (r.status === 'done') assert.ok(r.done && r.path, `${r.id}：できたものには done（日付）と path（場所）を入れる`);
    assert.ok([...r.title].length <= 40, `${r.id}：題名は40字まで`);
  }
});
