// 順位の山登り：今のデータの最高順位・約5秒の進み方・線の長さ
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readCsv } from '../src/lib/data.js';
import { bestRank, climb, along, CLIMB_MS, PEAK_MS } from '../src/lib/climb.js';

test('今のデータ：最高順位は team_ranks.csv のいちばん小さい順位', () => {
  const rows = readCsv('team_ranks').map(r => ({ round: Number(r.round), rank: Number(r.rank) }));
  assert.equal(bestRank(rows).rank, Math.min(...rows.map(r => r.rank)));
  assert.equal(
    bestRank([
      { round: 1, rank: 3 },
      { round: 2, rank: 5 },
      { round: 3, rank: 3 },
    ]).round,
    3,
  );
});

test('進み方：第1節から始まり、最高順位で止まり、今の節で終わる。戻らない', () => {
  for (const [n, peak] of [
    [22, 16],
    [5, 0],
    [5, 4],
    [2, 1],
  ]) {
    const c = climb(n, peak);
    assert.equal(c.total, CLIMB_MS + PEAK_MS);
    assert.equal(c.at(0), 0);
    assert.ok(Math.abs(c.at(c.peakAt) - peak) < 1e-9);
    assert.ok(Math.abs(c.at(c.peakAt + PEAK_MS - 1) - peak) < 1e-9);
    assert.ok(Math.abs(c.at(c.total) - (n - 1)) < 1e-9);
    let was = 0;
    for (let t = 0; t <= c.total; t += 16) {
      const k = c.at(t);
      assert.ok(k >= was && k <= n - 1);
      was = k;
    }
  }
});

test('線の上の場所と長さ', () => {
  const pts = [
    [0, 0],
    [3, 4],
    [3, 14],
  ];
  assert.deepEqual(along(pts, 0), { x: 0, y: 0, len: 0 });
  assert.deepEqual(along(pts, 1.5), { x: 3, y: 9, len: 10 });
  assert.deepEqual(along(pts, 2), { x: 3, y: 14, len: 15 });
});
