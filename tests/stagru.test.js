import test from 'node:test';
import assert from 'node:assert/strict';
import { stagruNewsUrl } from '../src/lib/stagru.js';

test('最新節のスタグルの案内：ホームゲームのある年の一覧へ', () => {
  const year = today => stagruNewsUrl(['2026-11-29', '2027-02-21'], today).slice(-4);
  assert.equal(year('2026-12-25'), '2026');
  assert.equal(year('2027-01-10'), '2026');   // オフの間は、記事のある前の年
  assert.equal(year('2027-02-14'), '2027');   // 7日前から新しい年
  assert.equal(year('2027-03-01'), '2027');
});
