// 端末側：引き継ぎの URL に入れてよいもの・送り直しの間隔
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const mem = new Map();
globalThis.localStorage = {
  getItem: k => mem.get(k) ?? null,
  setItem: (k, v) => mem.set(k, v),
  removeItem: k => mem.delete(k),
};
globalThis.addEventListener = () => {};
globalThis.document = { addEventListener() {}, visibilityState: 'visible' };
const store = await import('../src/card/store.js');
const { card } = JSON.parse(fs.readFileSync('tests/fixtures/card-v1.json', 'utf8'));

test('引き継ぎ：名前・推し・読み取ったカードだけ。鍵・友達・メモ・試合・見せない項目は入らない', () => {
  const text = h => Buffer.from(h.slice(1), 'base64url').toString(),
    full = {
      ...card,
      name: 'テゲ太',
      oshi: { id: 5, no: 9 },
      bio: 'ひみつ',
      m: [2000],
      show: { ...card.show, oshi: true },
    };
  const t = text(store.handoffOf(full, { p: 'ABC', at: 5 }));
  assert.deepEqual(JSON.parse(t), { n: 'テゲ太', o: { id: 5, no: 9 }, s: { p: 'ABC', at: 5 } });
  for (const x of [card.key.d, card.key.x, card.sk.d, card.ln, 'ひみつ', '2000']) assert.ok(!t.includes(x));
  assert.equal(JSON.parse(text(store.handoffOf({ ...full, show: { ...full.show, oshi: false } }, null))).o, null);
});
test('引き継ぎを受け取る：押すまで何も変えない。鍵は新しく作ったまま。変な中身で止まらない', async () => {
  await store.ready();
  const key = store.S.draft.key.d,
    h = store.handoffOf({ name: 'テゲ太', oshi: null, show: {} }, { p: 'ABC', at: 5 }),
    evil =
      'D' + Buffer.from(JSON.stringify({ n: 'x', c: card, key: card.key, o: { id: 'a' }, s: 1 })).toString('base64url');
  const d = store.readHandoff(h.slice(1));
  assert.equal(store.S.draft.name, '');
  assert.equal(store.S.scan, null);
  store.useHandoff(d);
  assert.equal(store.S.draft.name, 'テゲ太');
  assert.equal(store.S.scan.p, 'ABC');
  assert.equal(store.S.draft.key.d, key);
  store.useHandoff(store.readHandoff(evil.slice(1)));
  assert.equal(store.S.draft.key.d, key);
  assert.equal(store.S.draft.oshi, null);
  for (const x of ['', '%%%', 'AAAA', Buffer.from('null').toString('base64url')])
    assert.equal(store.readHandoff(x), null);
});
test('送り直し：だんだん長く、人によってばらばらに。30分より大きくは広がらない', () => {
  assert.equal(store.backoff(1, 0), 7500);
  assert.equal(store.backoff(1, 1), 22500);
  assert.ok(store.backoff(5, 0.5) > store.backoff(2, 0.5));
  assert.equal(store.backoff(20, 0.5), 30 * 60000);
});
