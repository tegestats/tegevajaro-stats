// 理想のスタメン（src/lib/myxi.js）：形はどれも11人・形を変えても誰も消えない・リンクに書いて読み戻せる
import test from 'node:test';
import assert from 'node:assert/strict';
import { FORMATIONS, slotsOf, refit, encodeHash, decodeHash, postLines, fromLineup } from '../src/lib/myxi.js';
import { readCsv } from '../src/lib/data.js';
import { CLUB_LIST } from '../src/config/clubs.js';
import { flatPost, xLength } from '../src/lib/util.js';

test('理想のスタメン：どのフォーメーションも11人で、形の名前と人数が合う', () => {
  for (const f of FORMATIONS) {
    const s = slotsOf(f.id);
    assert.equal(s.length, 11, f.id);
    assert.equal(s.filter(x => x.group === 'GK').length, 1, f.id);
    assert.deepEqual(
      f.rows
        .slice(1)
        .map(r => r.length)
        .join('-')
        .startsWith(f.id.slice(0, 1)),
      true,
      f.id,
    );
  }
});

test('理想のスタメン：形を変えても選んだ11人はそのまま', () => {
  const xi = Array.from({ length: 11 }, (_, i) => `p${i}`);
  for (const a of FORMATIONS)
    for (const b of FORMATIONS) {
      assert.deepEqual([...refit(a.id, b.id, xi)].sort(), [...xi].sort(), `${a.id}→${b.id}`);
    }
});

test('理想のスタメン：リンク（#）に書いて読み戻せる・ポスト文が長すぎない', () => {
  const players = readCsv('players');
  const noOf = new Map(players.map(p => [p.name, p.no]));
  const nameOf = new Map(players.map(p => [String(Number(p.no)), p.name]));
  const names = players.map(p => p.name);
  const pos = Array(11).fill(null);
  pos[2] = [30, 70];
  pos[10] = [55, 14];
  const st = { f: '4-4-2', xi: names.slice(0, 11), c: 3, bench: names.slice(11, 20), pos, opp: '鳥栖' };
  const back = decodeHash('#' + encodeHash(st, noOf), nameOf);
  assert.deepEqual(back, st);
  // いちばん長い名前の11人でも、X の文字数（280）に収まる
  const longest = [...names].sort((a, b) => b.length - a.length).slice(0, 11);
  const text = flatPost(
    postLines(
      { f: '4-4-2', xi: longest, c: 0, bench: [], oppFull: '北海道コンサドーレ札幌', round: 38 },
      '#テゲバジャーロ宮崎 #テゲバ #テゲスタ',
    ),
  );
  assert.ok(xLength(text, 'https://tegestats.com/myxi/#f=x') <= 280, text);
});

test('理想のスタメン：はじめに入れる前節のスタメンが作れる', () => {
  const rows = readCsv('lineups');
  const last = Math.max(...rows.map(r => Number(r.round)));
  const r = fromLineup(rows.filter(x => Number(x.round) === last));
  assert.ok(r && r.xi.length === 11 && new Set(r.xi).size === 11);
});

test('理想のスタメン：今季のキャプテンは在籍選手', async () => {
  const { SITE } = await import('../src/config/site.js');
  assert.ok(
    readCsv('players').some(p => p.name === SITE.captain),
    SITE.captain,
  );
});

test('理想のスタメン：「今はチームにいない選手」は players.csv の表記どおり', async () => {
  const { SITE } = await import('../src/config/site.js');
  const names = new Set(readCsv('players').map(p => p.name));
  for (const n of SITE.notInSquad) assert.ok(names.has(n), n);
});

test('スタメン予想：対戦相手はどのクラブでもポスト文が長すぎない', () => {
  const names = readCsv('players').map(p => p.name);
  const longest = [...names].sort((a, b) => b.length - a.length).slice(0, 11);
  for (const [, full] of CLUB_LIST) {
    const text = flatPost(
      postLines(
        { f: '3-4-2-1', xi: longest, c: 0, bench: [], oppFull: full, round: 38 },
        '#テゲバジャーロ宮崎 #テゲバ #テゲスタ',
      ),
    );
    assert.ok(xLength(text, 'https://tegestats.com/myxi/#f=x') <= 280, text);
  }
});

test('スタメン予想：選べる選手はみんな背番号入りシャツの絵がある', async () => {
  const fs = await import('node:fs');
  const { SITE } = await import('../src/config/site.js');
  for (const p of readCsv('players').filter(p => !SITE.notInSquad.includes(p.name))) {
    for (const d of ['numbers', 'numbers-s'])
      assert.ok(fs.existsSync(`public/chars/${d}/${p.no}.png`), `${d}/${p.no}.png（${p.name}）`);
  }
  assert.ok(fs.existsSync('public/chars/jersey-mask.png') && fs.existsSync('public/chars/jersey-mask-s.png'));
});

test('控え（benches.csv）：名簿にいる選手・1試合9人まで・その節の先発と重ならない', () => {
  const names = new Set(readCsv('players').map(p => p.name));
  const lu = readCsv('lineups');
  const by = {};
  readCsv('benches').forEach(r => (by[r.round] ||= []).push(r.name));
  for (const [round, list] of Object.entries(by)) {
    assert.ok(list.length <= 9, `第${round}節の控えが${list.length}人`);
    for (const n of list) {
      assert.ok(names.has(n), `第${round}節の控え ${n} が players.csv にない`);
      assert.ok(!lu.some(r => r.round === round && r.name === n), `第${round}節の控え ${n} が先発にもいる`);
    }
  }
});
