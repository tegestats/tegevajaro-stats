// 流れる帯に出す記録の選び方
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tickerItems } from '../src/lib/ticker.js';

const rec = (id, champs = 1) => ({ kind: 'r', id, top: [...Array(champs).fill({ rank: 1 }), { rank: 2 }] });

test('1位が1人のランキングだけを、重ならずに選ぶ', () => {
  const items = [{ kind: 't', id: 'topic' }, rec('tie', 3), ...Array.from({ length: 30 }, (_, i) => rec(`r${i}`))];
  for (let day = 0; day < 40; day++) {
    const ids = tickerItems(items, day, 12).map(s => s.id);
    assert.equal(ids.length, 12);
    assert.equal(new Set(ids).size, 12);
    assert.ok(!ids.includes('tie') && !ids.includes('topic'));
  }
});

test('日が変わると中身も変わる。少ないときはあるだけ出す', () => {
  const items = Array.from({ length: 30 }, (_, i) => rec(`r${i}`));
  assert.notDeepEqual(tickerItems(items, 1, 12), tickerItems(items, 2, 12));
  assert.equal(tickerItems(items.slice(0, 5), 3, 12).length, 5);
});
