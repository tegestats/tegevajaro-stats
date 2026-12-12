// ほしい！（テゲスタ！にほしい機能の要望）の受付の形
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWant, validateHeart, WANT_KINDS } from '../src/validate.js';

test('ふつうの要望は通り、種類・名前・本文を整えて返す', () => {
  const r = validateWant({ kind: 'ランキング', nickname: ' テゲ太郎 ', body: '雨の日に強い男\r\nランキングがほしい！' });
  assert.equal(r.ok, true);
  assert.deepEqual(r.value, { kind: 'ランキング', nickname: 'テゲ太郎', body: '雨の日に強い男\nランキングがほしい！' });
});
test('知らない種類は「その他」にする', () => {
  assert.equal(validateWant({ kind: 'なにか', body: 'スマホで文字を大きくしたい' }).value.kind, 'その他');
  assert.ok(WANT_KINDS.includes('見やすさ'));
});
test('短すぎ・長すぎ・URL・おとり欄は受けない', () => {
  assert.equal(validateWant({ body: 'あ' }).ok, false);
  assert.equal(validateWant({ body: 'あ'.repeat(401) }).ok, false);
  assert.equal(validateWant({ body: 'これ見て https://example.com' }).ok, false);
  assert.equal(validateWant({ body: 'ランキングがほしい', website: 'spam' }).ok, false);
  assert.equal(validateWant({ body: 'ランキングがほしい', nickname: 'あ'.repeat(21) }).ok, false);
});
test('いいね！は ほしい！（w〇）も受ける', () => {
  assert.equal(validateHeart({ id: 'w12', on: true }, '[rcw]', 5).ok, true);
  assert.equal(validateHeart({ id: 's12', on: true }, '[rcw]', 5).ok, false);
});
