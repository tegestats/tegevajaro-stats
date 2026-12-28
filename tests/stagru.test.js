import test from 'node:test';
import assert from 'node:assert/strict';
import { stagruNewsUrl, stagruData, genresOf, freqOf, matchItem } from '../src/lib/stagru.js';
import { readCsv } from '../src/lib/data.js';

test('最新節のスタグルの案内：ホームゲームのある年の一覧へ', () => {
  const year = today => stagruNewsUrl(['2026-11-29', '2027-02-21'], today).slice(-4);
  assert.equal(year('2026-12-25'), '2026');
  assert.equal(year('2027-01-10'), '2026'); // オフの間は、記事のある前の年
  assert.equal(year('2027-02-14'), '2027'); // 7日前から新しい年
  assert.equal(year('2027-03-01'), '2027');
});

test('スタグルのジャンル：メニューの言葉から決める', () => {
  assert.deepEqual(genresOf(['アイス ブレンド']), ['ドリンク']);
  assert.deepEqual(genresOf(['ホットドッグ4種、カフェ・オ・レアイス']), ['パン・バーガー・タコス', 'ドリンク']);
  assert.deepEqual(genresOf(['ロールおかずクレープ']), ['パン・バーガー・タコス']);
  assert.deepEqual(genresOf(['あげぱんアイス']), ['スイーツ']);
  assert.deepEqual(genresOf([]), []);
});

test('スタグルのジャンル：メニューのあるお店は、どれかのジャンルに入る（新しいメニューの言葉の足し忘れに気づくため）', () => {
  const OK = ['cozy farm']; // みかんの加工品：あてはまるジャンルがない
  const { shops } = stagruData(readCsv('stagru'), readCsv('stagru_shops'));
  assert.deepEqual(
    shops.filter(s => s.items.length && !s.genres.length && !OK.includes(s.name)).map(s => s.name),
    [],
  );
});

test('スタグルの出店回数の分け方とメニューの検索', () => {
  assert.deepEqual([19, 10, 9, 5, 4, 2, 1, 0].map(freqOf), ['10', '10', '5', '5', '2', '2', '1', '0']);
  assert.equal(matchItem(['たこ焼き', 'チーズハットグ'], 'ちーず'), 'チーズハットグ');
  assert.equal(matchItem(['たこ焼き'], 'た'), undefined);
  assert.equal(matchItem(['餃子'], '餃'), '餃子');
  assert.equal(matchItem(['焼き餃子'], 'ギョウザ'), '焼き餃子');
  assert.equal(matchItem(['鶏の唐揚げ'], 'からあげ'), '鶏の唐揚げ');
  assert.equal(matchItem(['からあげ'], '唐揚げ'), 'からあげ');
});
