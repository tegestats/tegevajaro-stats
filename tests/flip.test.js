// 称号カードめくり：伏せるとき・伏せないとき・めくったあとの覚え方（src/config/inline.js の FLIP_EARLY をそのまま動かす）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FLIP_EARLY } from '../src/config/inline.js';

function run({ hash = '', store = {}, round = '第22節', id = 'rank-iron', noStorage = false } = {}) {
  const cls = new Set(), on = {}, li = { hasAttribute: () => false, focus() { this.focused = true; } };
  const card = { id, dataset: { flip: round }, classList: { add: c => cls.add(c), remove: c => cls.delete(c), contains: c => cls.has(c) },
    addEventListener: (k, f) => { on[k] = f; }, querySelector: () => li };
  const btn = { closest: s => (s === '.flip-btn' ? btn : null) };
  const localStorage = { getItem: k => { if (noStorage) throw new Error('x'); return store[k] ?? null; }, setItem: (k, v) => { store[k] = v; } };
  new Function('document', 'location', 'localStorage', 'addEventListener', FLIP_EARLY)({ currentScript: { parentElement: card }, activeElement: btn }, { hash }, localStorage, () => {});
  return { cls, store, li, press: () => on.click({ target: btn, stopPropagation() {} }) };
}

test('はじめは伏せる。押すと開き、同じ節の間は開いたまま、次の節でまた伏せる', () => {
  const a = run();
  assert.ok(a.cls.has('flip'));
  a.press(); a.press();
  assert.ok(!a.cls.has('flip') && a.cls.has('flipped') && a.li.focused);
  assert.deepEqual(JSON.parse(a.store['tg:flip']), { r: '第22節', o: ['rank-iron'] });
  assert.ok(!run({ store: a.store }).cls.has('flip'));
  assert.ok(run({ store: a.store, id: 'rank-streak' }).cls.has('flip'));   // ほかのカードは伏せたまま
  assert.ok(run({ store: a.store, round: '第23節' }).cls.has('flip'));
});

test('# つきのリンク・X の共有から来たとき、覚えられない端末では、伏せない', () => {
  assert.ok(!run({ hash: '#rank-iron' }).cls.has('flip'));
  assert.ok(!run({ noStorage: true }).cls.has('flip'));
});

test('覚えた中身が壊れていても動く', () => {
  assert.ok(run({ store: { 'tg:flip': '{"r":"第22節"}' } }).cls.has('flip'));
});
