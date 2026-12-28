// 声の打ち上げ：掲載済みの声だけが出るか、短くしても意味が変わらないところで切れているか
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { koeList, koeShort, KOE_MAX } from '../src/lib/koe.js';

test('出るのは suki.json にある声だけ。文は本文の先頭そのまま（言葉を足したり変えたりしない）', () => {
  const pub = new Map(JSON.parse(fs.readFileSync('src/data/suki.json', 'utf8')).map(r => [r.no, r]));
  const list = koeList();
  assert.ok(list.length > 0);
  for (const k of list) {
    const r = pub.get(k.n);
    assert.ok(r, `${k.n}番は suki.json にない`);
    assert.ok(r.body.replace(/\s+/g, ' ').trim().startsWith(k.t));
    assert.ok([...k.t].length <= KOE_MAX);
    if (k.m) assert.match(k.t, /[。！？!?笑wｗ]\p{Extended_Pictographic}*$/u);
  }
});

test('短くしかた：文の終わりで切る・「でも」の前では切らない・切れない声は出さない', () => {
  const a = 'あ'.repeat(28) + '。',
    b = 'い'.repeat(28) + '。',
    c = 'う'.repeat(28) + '。';
  assert.deepEqual(koeShort(a + b), { t: a + b, more: false });
  assert.deepEqual(koeShort(a + b + c), { t: a + b, more: true });
  assert.deepEqual(koeShort(`${a}でも${b}${c}`), { t: `${a}でも${b}`, more: true });
  assert.equal(koeShort(`${'あ'.repeat(40)}。でも、${'い'.repeat(40)}。`), null);
  assert.equal(koeShort('あ'.repeat(90)), null);
  assert.deepEqual(koeShort(`最高！！🔥🔥${'え'.repeat(60)}。`), { t: '最高！！🔥🔥', more: true });
  // かぎかっこの中の「。！」では切らない
  assert.equal(
    koeShort(`「最高！」と叫んだ${'え'.repeat(40)}。${'お'.repeat(40)}。`).t,
    `「最高！」と叫んだ${'え'.repeat(40)}。`,
  );
  assert.equal(koeShort('  \n '), null);
});
