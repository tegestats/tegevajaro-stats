import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PLAYERS } from '../src/lib/cardnames.js';
import { dayOf } from '../src/lib/cardcore.js';
import { indexCard, findCards, choices, filterCount, oshiLevel, OSHI_LINES, NO_FILTER } from '../src/lib/cardfind.js';

const D = s => dayOf(s), P = new Map([[1, { no: 26, name: '宮脇 茂夫', yo: 'みやわき しげお MIYAWAKI Shigeo' }], [2, { no: 2, name: '長友 海翔', yo: 'ながとも かいと' }]]);
const M = new Map([[D('2026-12-12'), { opp: '大分', ha: 'A' }], [D('2026-11-01'), { opp: '栃木C', ha: 'H' }]]);
const F = {
  a: { name: 'ゆうた', day: D('2026-12-12'), oshi: { id: 1, no: 26 }, style: 1, memo: '駅で会った' },
  b: { name: 'サクラ', day: D('2026-12-30'), first: D('2026-11-01'), met: 4, oshi: { id: 2, no: 2 }, style: 'タオルを回す', bio: '毎回いきます', sameOshi: true },
  c: { name: 'てげうま', day: D('2026-02-11'), oshi: { id: 0, no: 0 } },
  d: { name: 'あおい', day: D('2025-12-05') },
};
const all = Object.entries(F).map(([k, f]) => indexCard(k, f, { player: id => P.get(id), match: d => M.get(d), style: v => (v === 1 ? '手拍子で応援' : v || '') }));
const find = o => findCards(all, { ...NO_FILTER, ...o }).map(x => x.k).join('');

test('カード帳の言葉：名前・メモ・自己紹介・応援スタイル・推し・相手・日付のどれでも見つかる', () => {
  for (const [q, want] of [['', 'bacd'], ['さくら', 'b'], ['ｻｸﾗ', 'b'], ['駅', 'a'], ['毎回', 'b'], ['手拍子', 'a'], ['タオル', 'b'], ['宮脇茂夫', 'a'], ['宮脇 茂夫', 'a'], ['みやわき', 'a'], ['miyawaki', 'a'], ['箱推し', 'c'],
    ['26', 'a'], ['26番', 'a'], ['背番号2', 'b'], ['2', 'b'], ['大分', 'a'], ['大分戦', 'a'], ['アウェイ', 'a'], ['栃木', 'b'],
    ['12月', 'bad'], ['1月', ''], ['2月', 'c'], ['12/12', 'a'], ['2/12', ''], ['2026/12', 'ba'], ['2026年12月', 'ba'], ['12月5日', 'd'], ['2025年', 'd'], ['11/1', 'b'], ['12月 大分', 'a'], ['大分　さくら', ''], ['.*', ''], ['ない', '']]) assert.equal(find({ q }), want, q);
});
test('カード帳のしぼりこみと並び順', () => {
  assert.equal(find({ oshi: '1' }), 'a'); assert.equal(find({ oshi: '0' }), 'c'); assert.equal(find({ month: '2026-11' }), 'b'); assert.equal(find({ opp: '大分' }), 'a'); assert.equal(find({ style: 'タオルを回す' }), 'b');
  assert.equal(find({ again: true }), 'b'); assert.equal(find({ same: true }), 'b'); assert.equal(find({ memo: true }), 'a'); assert.equal(find({ month: '2026-12', opp: '栃木C' }), 'b');
  assert.equal(find({ sort: 'old' }), 'dcba'); assert.equal(find({ sort: 'met' }), 'bacd'); assert.equal(find({ sort: 'name' }), 'dbca'); assert.equal(find({ sort: 'no' }), 'bacd');
  assert.equal(filterCount({ ...NO_FILTER, q: 'x', sort: 'met', oshi: '0', memo: true }), 2);
  assert.deepEqual(choices(all), { oshi: ['2', '1', '0'], month: ['2026-12', '2026-11', '2026-02', '2025-12'], opp: ['栃木C', '大分'].sort((a, b) => a.localeCompare(b, 'ja')), style: ['タオルを回す', '手拍子で応援'].sort((a, b) => a.localeCompare(b, 'ja')) });
});
test('見本のカード：30枚とも形が正しく、しるしは demo で始まる', async () => {
  globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
  globalThis.addEventListener ??= () => {}; globalThis.document ??= { addEventListener() {} };
  const { demoFriends, DEMO } = await import('../src/card/demo.js'), { normalizeFriend } = await import('../src/lib/cardcore.js'), { isDemo } = await import('../src/card/store.js');
  const O = JSON.parse(fs.readFileSync('src/card/options.json', 'utf8')), players = [...P].map(([id, p]) => ({ id, ...p, off: false })), days = [...M].map(([day, m]) => ({ day, ...m, gf: 1, ga: 0 }));
  const l = demoFriends(players, days, O.styles, { id: 1, no: 26 }); assert.equal(l.length, DEMO); assert.equal(new Set(l.map(x => x[0])).size, DEMO);
  for (const [k, f] of l) { assert.ok(isDemo(k)); const r = normalizeFriend(f, PLAYERS); assert.ok(r.ok, f.name + (r.error || '')); assert.equal(r.value.met, f.met); }
  assert.ok(l.some(x => x[1].met) && l.some(x => x[1].sameOshi) && l.some(x => x[1].memo));
});
test('背番号あつめの色：人数で10段階。100人で最後', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 9, 10, 20, 30, 50, 69, 70, 99, 100, 1200].map(oshiLevel), [0, 1, 2, 3, 3, 4, 4, 5, 6, 7, 8, 8, 9, 9, 10, 10]);
  const css = fs.readFileSync('src/styles/card.css', 'utf8'); OSHI_LINES.forEach((_, i) => assert.ok(css.includes(`.cd-z${i + 1} {`)));
});
test('遊び方のページ：書いてあるボタンの名前が画面と同じ。絵に文字を入れない。絵の番号は、いまの選手にいない', async () => {
  const g = fs.readFileSync('src/card/guide.astro', 'utf8'), m = fs.readFileSync('src/card/main.js', 'utf8'), names = [...new Set([...g.matchAll(/「([^」]+)」/g)].map(x => x[1]))];
  assert.ok(names.length >= 5); for (const n of names) assert.ok(m.includes(`'${n}'`), n);
  const art = await import('../src/card/guideart.js'); for (const [k, f] of Object.entries(art).filter(x => x[0] !== 'useFaces' && x[0] !== 'FACE_SIZE')) { const s = f(); assert.doesNotMatch(s, /<text|style=|NaN|undefined/, k); assert.match(s, /^<svg [^>]*aria-hidden/); }
  const { readCsv } = await import('../src/lib/data.js'), nos = new Set(readCsv('players').map(p => Number(p.no))), src = fs.readFileSync('src/card/guideart.js', 'utf8');
  for (const n of [4, 12, 3]) assert.ok(src.includes(`no: ${n}`) && !nos.has(n), `絵の ${n} 番`);
});
test('安心ガイド：大事な6つが上に見えていて、くわしい説明は閉じてある。安全に関わる文が残っている', () => {
  const s = fs.readFileSync('src/card/safety.astro', 'utf8'), top = s.slice(s.indexOf('const first'), s.indexOf('const parts'));
  assert.equal((top.match(/\[art\./g) || []).length, 6); for (const w of ['ニックネーム', '保護者', '#9110', '110番', '偽物', '取り消せません']) assert.ok(top.includes(w), w);
  for (const w of ['tegestats.com', '写真に撮って送ったり', '元に戻せない形', '5週間', '2年使われていない', 'ほかのスマホを全部閉じる', '運営者', '顔や指紋の情報', '電子署名']) assert.ok(s.includes(w), w);
  assert.ok(s.includes('id="delete"') && (s.match(/open=\{false\}/g) || []).length === 2);
});
test('顔の画像：6つとも、書いてある大きさと合っていて軽い', async () => {
  const { FACE_SIZE } = await import('../src/card/guideart.js'), js = fs.readFileSync('src/card/faces.js', 'utf8');
  assert.equal(Object.keys(FACE_SIZE).length, 6);
  for (const [k, size] of Object.entries(FACE_SIZE)) { const b = fs.readFileSync(`src/card/faces/${js.match(new RegExp(`import ${k} from './faces/([^?]+)`))[1]}`), at = b.indexOf('VP8X') + 12; assert.deepEqual([b.readUIntLE(at, 3) + 1, b.readUIntLE(at + 3, 3) + 1], size, k); assert.ok(b.length < 40000, k); }
});
