// つながるページ移動：背番号が1人に1つ（選手ページの #no-〇〇 が重ならない）・背番号の画像がある・レースに渡す背番号が名前と合う
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { readCsv } from '../src/lib/data.js';
import { raceData } from '../src/lib/race.js';

test('背番号は重ならず、画像がある', () => {
  const nos = readCsv('profiles').map(p => p.no).filter(Boolean);
  assert.equal(new Set(nos).size, nos.length);
  for (const n of nos) assert.ok(fs.existsSync(`public/chars/numbers-s/${n}.png`), `背番号${n}の画像がない`);
});

test('レースの行の背番号：外れた人がいても名前とずれない。背番号のない人は空', () => {
  const rows = ['A', 'B', 'C', 'D'].map(name => ({ name, display: '' }));
  const d = raceData({ unit: '点', rounds: [1], rows, events: ['A', 'C', 'D'].map(name => ({ round: 1, name })), nos: new Map([['A', '7'], ['B', '8'], ['D', '10']]) });
  assert.deepEqual([d.names, d.nos], [['A', 'C', 'D'], ['7', '', '10']]);
});
