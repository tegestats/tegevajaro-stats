// 得点レース：最後の形が今のランキングと同じか、節ごとの順位が正しいか
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getData, readCsv } from '../src/lib/data.js';
import { raceData, raceAt } from '../src/lib/race.js';

test('今のデータ：最後は「エース度」と同じ人・同じ順位・同じ点数', () => {
  const rows = getData().rankings.find(r => r.meta.id === 'share').rows;
  const goals = readCsv('goals').filter(g => g.scorer !== 'オウンゴール');
  const d = raceData({ unit: '点', rounds: readCsv('matches').map(m => m.round), rows, events: goals.map(g => ({ round: g.round, name: g.scorer })) });
  const last = raceAt(d, d.rounds.length - 1);
  assert.deepEqual(last.map(x => [d.names[x.i], x.rank]), rows.slice(0, 5).map(r => [r.name, r._rank]));
  for (const x of last) {
    assert.equal(x.n, goals.filter(g => g.scorer === d.names[x.i]).length);
    assert.match(rows.find(r => r.name === d.names[x.i]).display, new RegExp(`点中${x.n}点`));
  }
  assert.ok(!d.names.includes('オウンゴール'));
});

test('節ごとの順位：入れ替わり・同じ数は同じ順位・上位だけ・途中で上位にいた人も残る', () => {
  const rows = ['A', 'B', 'C', 'D'].map(name => ({ name, display: '' }));
  const ev = [[1, 'B'], [1, 'C'], [2, 'A'], [2, 'A'], [4, 'A'], [4, 'B']].map(([round, name]) => ({ round, name }));
  const d = raceData({ unit: '点', rounds: ['4', '1', '2', '3'], rows, events: ev, top: 2 });
  assert.deepEqual(d.rounds, [1, 2, 3, 4]);
  assert.deepEqual(d.names, ['A', 'B', 'C']);   // D は一度も入らない
  const at = k => raceAt(d, k).map(x => `${x.rank}${d.names[x.i]}${x.n}`).join(' ');
  assert.equal(at(0), '1B1 1C1');
  assert.equal(at(1), '1A2 2B1');
  assert.equal(at(3), '1A3 2B2');
});
