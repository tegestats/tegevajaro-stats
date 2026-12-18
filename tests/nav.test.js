import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NAV, TIPS, NAV_IC, isNew, isWide } from '../src/config/nav.js';

test('メニュー（src/config/nav.js）：id は重ならず、アイコン・ひとことがそろっている', () => {
  assert.equal(new Set(NAV.map(n => n.id)).size, NAV.length);
  for (const n of [...NAV, ...TIPS]) {
    assert.ok(NAV_IC[n.icon], `アイコンがない：${n.label}`);
    assert.ok(n.label);
  }
  for (const n of NAV) assert.ok(n.desc && n.desc.length <= 16, `ひとことは16字まで：${n.label}`);
});

test('メニュー：NEW は公開から30日のあいだだけ。チップのあるページは横いっぱい', () => {
  const n = { since: '2026-12-17' };
  assert.equal(isNew(n, Date.parse('2026-12-20T00:00:00+09:00')), true);
  assert.equal(isNew(n, Date.parse('2027-01-20T00:00:00+09:00')), false);
  assert.equal(isNew(n, Date.parse('2026-12-10T00:00:00+09:00')), false);
  assert.equal(isNew({}), false);
  assert.equal(isWide({ chips: [['a', 'A']] }), true);
  assert.equal(isWide({}), false);
});
