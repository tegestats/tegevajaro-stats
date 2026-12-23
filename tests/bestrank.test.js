// J2順位の推移：今季の最高順位
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readCsv } from '../src/lib/data.js';
import { bestRank } from '../src/lib/bestrank.js';

test('今のデータ：最高順位は team_ranks.csv のいちばん小さい順位', () => {
  const rows = readCsv('team_ranks').map(r => ({ round: Number(r.round), rank: Number(r.rank) }));
  assert.equal(bestRank(rows).rank, Math.min(...rows.map(r => r.rank)));
  assert.equal(bestRank([{ round: 1, rank: 3 }, { round: 2, rank: 5 }, { round: 3, rank: 3 }]).round, 3);
});
