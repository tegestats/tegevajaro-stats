// つながるページ移動：背番号が1人に1つ（選手ページの #no-〇〇 が重ならない）・背番号の画像がある
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { readCsv } from '../src/lib/data.js';

test('背番号は重ならず、画像がある', () => {
  const nos = readCsv('profiles')
    .map(p => p.no)
    .filter(Boolean);
  assert.equal(new Set(nos).size, nos.length);
  for (const n of nos) assert.ok(fs.existsSync(`public/chars/numbers-s/${n}.png`), `背番号${n}の画像がない`);
});
