// ほしい機能（匿名・本文だけ）の受付の形
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWant } from '../src/validate.js';

test('本文だけを整えて返す（名前などほかの値は受け取らない）', () => {
  const r = validateWant({ body: '対戦成績の\r\nページがほしい！', nickname: 'テゲ太郎', kind: 'ランキング' });
  assert.equal(r.ok, true);
  assert.deepEqual(r.value, { body: '対戦成績の\nページがほしい！' });
});
test('短すぎ・長すぎ・URL・おとり欄は受けない', () => {
  assert.equal(validateWant({ body: 'あ' }).ok, false);
  assert.equal(validateWant({ body: 'あ'.repeat(401) }).ok, false);
  assert.equal(validateWant({ body: 'これ見て https://example.com' }).ok, false);
  assert.equal(validateWant({ body: 'ランキングがほしい', website: 'spam' }).ok, false);
});
