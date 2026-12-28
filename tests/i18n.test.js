// 英語表示の辞書の確かめ：型の書き方がそろっているか、データから入る文（応援のひとこと・更新履歴・スポット・リンク・てげ好き・インタビュー）に英語があるか
// 英語がないと、英語表示でもその文だけ日本語のまま出る（ページは壊れない）。足したら src/i18n/dict-*.json に英語を足す（docs/i18n.md）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { readCsv } from '../src/lib/data.js';
import { koeList } from '../src/lib/koe.js';
import { i18nData } from '../src/lib/i18n-data.js';
import { JP, makeNamer, makeKey, makePatterns, lookup, render } from '../src/lib/i18n.js';

const { dict, names } = i18nData();
const namer = makeNamer(names);
const pats = makePatterns(dict);
const keyOf = t => makeKey([t], namer).key;
const has = t => lookup(keyOf(t), dict, pats) !== undefined;

test('英語の型：日本語の型にない {n}・<n> を使っていない', () => {
  for (const [k, v] of Object.entries(dict)) {
    const kv = new Set([...k.matchAll(/\{(\d+)\}/g)].map(m => m[1]));
    const kk = new Set([...k.matchAll(/<(\d+)>/g)].map(m => m[1]));
    for (const m of v.matchAll(/\{(\d+)(?:\|[^}]*)?\}/g))
      assert.ok(kv.has(m[1]), `「${k}」の英語に {${m[1]}} がない値`);
    for (const m of v.matchAll(/<(\d+)>/g)) assert.ok(kk.has(m[1]), `「${k}」の英語に <${m[1]}> がない要素`);
    assert.ok(!JP.test(v.replace(/日本語/g, '')), `「${k}」の英語に日本語が残っている：${v}`);
  }
});

test('はめこみ：数・序数・月・固有名詞', () => {
  const r = (ja, en) => {
    const { key, vals } = makeKey([ja], namer);
    return render(en, vals, namer).join('');
  };
  assert.equal(r('1試合', '{0} {0|game|games}'), '1 game');
  assert.equal(r('3試合', '{0} {0|game|games}'), '3 games');
  assert.equal(r('22位', '{0|ord}'), '22nd');
  assert.equal(r('12月', '{0|mon}'), 'Dec');
  assert.equal(r('茂木 秀', '{0}'), 'Shu Mogi');
  assert.equal(r('大分トリニータ戦', 'vs {0}'), 'vs Oita Trinita');
});

test('選手名：名簿のローマ字から「名 名字」で作る', () => {
  for (const p of readCsv('profiles')) {
    assert.ok(names[p.name], `${p.name} の英語名がない（profiles.csv の romaji を入れる）`);
    assert.doesNotMatch(names[p.name], JP);
  }
});

test('応援のひとこと（cheers.csv）はすべて英語がある', () => {
  for (const c of readCsv('cheers')) assert.ok(has(c.text), `応援のひとこと「${c.text}」の英語がない`);
});

test('更新履歴（updates.json）はすべて英語がある', () => {
  for (const d of JSON.parse(fs.readFileSync('src/data/updates.json', 'utf8')))
    for (const it of d.items) assert.ok(has(it.text), `更新履歴「${it.text}」の英語がない`);
});

test('おすすめスポット（spots.csv）の名前・ひとことに英語がある', () => {
  for (const s of readCsv('spots')) {
    assert.ok(has(s.name), `スポット「${s.name}」の英語がない`);
    assert.ok(has(s.info), `スポット「${s.name}」のひとことの英語がない`);
  }
});

test('リンク集（links.csv）の名前に英語がある', () => {
  for (const l of readCsv('links')) assert.ok(has(l.name), `リンク「${l.name}」の英語がない`);
});

test('声の打ち上げ：短くした声にも英語がある', () => {
  for (const k of koeList()) assert.ok(has(k.t), `短くした声「${k.t}」の英語がない（型：${keyOf(k.t)}）`);
});

test('てげ好き（suki.json）の声に英語がある', () => {
  for (const s of JSON.parse(fs.readFileSync('src/data/suki.json', 'utf8'))) {
    assert.ok(has(String(s.body).replace(/\s+/g, ' ')), `てげ好き ${s.id} の本文の英語がない`);
    assert.ok(
      !JP.test(s.nickname) || has(`${s.nickname}さん`),
      `てげ好き ${s.id} の名前「${s.nickname}さん」の英語がない`,
    );
  }
});

test('インタビュー（interviews.csv）の題に英語がある', () => {
  for (const i of readCsv('interviews')) assert.ok(has(i.title), `インタビュー「${i.title}」の英語がない`);
});
