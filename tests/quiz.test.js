// クイズ：問題の点検・出題表・記録の計算
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { readCsv } from '../src/lib/data.js';
import { dayQuestions, superDay, fresh, parse, answer, totals, outcome, isAgain, award, zukan, sourceUrl, jstDay, addDays, backup, readBackup, restore } from '../src/quiz/core.js';
import { quizFacts, checkQuestions, makePlan, outdated, restOutdated } from '../src/quiz/plan.js';
import { seal, unseal, readVault } from '../src/quiz/vault.js';
const titles = JSON.parse(fs.readFileSync('src/quiz/titles.json', 'utf8'));
const facts = quizFacts(readCsv);
// 本物の問題は暗号の中（鍵のある PC だけで点検する。GitHub の自動テストでは飛ばす）。計算のテストは、下の架空の問題で見る
const real = readVault(), skip = real ? false : 'クイズの鍵がない環境';
const goal = facts.goals.find(g => g.team === '宮崎');   // 見本の q0003 だけは、本物の試合記録と突き合わせる
const sample = (id, level, o = {}) => ({ id, level, genre: '見本', type: id, q: `見本の問題${id}`, choices: ['あ', 'い', 'う', 'え'], answer: 0, hint: 'ヒント', title: '見本', trivia: '見本', sources: [{ name: '公式', url: 'https://www.jleague.jp/' }], checked: '2026-12-28', status: 'ok', en: { q: id, choices: ['a', 'b', 'c', 'd'], hint: 'hint', title: 'sample', trivia: 'sample' }, ...o });
const questions = [
  sample('q0001', 'easy'), sample('q0002', 'easy'), sample('q0003', 'normal', { choices: [goal.scorer, 'い', 'う', 'え'], fact: { round: goal.round, goal: 1 } }),
  sample('q0004', 'normal'), sample('q0005', 'hard'), sample('q0006', 'hard'), sample('q0007', 'super'),
];
const schedule = { days: { '2026-12-28': ['q0001', 'q0003', 'q0005'], '2027-01-02': ['q0002', 'q0004', 'q0006'], '2027-01-03': ['q0001', 'q0003', 'q0005'] }, super: { '2027-01-02': 'q0007' } };
const by = id => questions.find(q => q.id === id);

test('クイズの問題：正解が1つ・選択肢の重複なし・公式の出典あり・試合記録と一致', { skip }, () => {
  assert.deepEqual(checkQuestions(real.questions, facts), []);
});

test('クイズの点検：だめな問題を見つける', () => {
  assert.deepEqual(checkQuestions(questions, facts), []);
  const bad = (o, re) => assert.match(checkQuestions([{ ...by('q0003'), ...o }], facts).join(), re);
  bad({ choices: ['見本 太郎', '見本太郎', 'a', 'b'] }, /選択肢が重なっている/);
  bad({ sources: [] }, /出典/);
  bad({ sources: [{ name: 'x', url: 'https://jleague.jp.example.com/' }] }, /出典/);
  bad({ answer: [0, 1] }, /正解が1つ/);
  bad({ answer: 1 }, /得点者/);
  bad({ once: true }, /時点/);
  bad({ status: undefined }, /確認状態/);
});

test('選手が抜けた・番号が変わった問題は、組み立てを止めずに休みにする。図鑑には残り、出題はほかの問題にかわる', () => {
  const [a, b] = facts.profiles, f = p => ({ profiles: p });
  const no = sample('q0008', 'easy', { choices: [a.name, b.name, facts.profiles[2].name, facts.profiles[3].name], fact: { where: { no: String(a.no) } } });
  const hint = sample('q0009', 'easy', { choices: [a.name, 'い', 'う', 'え'], hint: `今の背番号${a.no}` });
  for (const q of [no, hint]) {
    assert.equal(outdated(q, facts), false);
    assert.equal(outdated(q, f(facts.profiles.slice(1))), true);
    assert.equal(outdated(q, f([{ ...a, no: '199' }, ...facts.profiles.slice(1)])), true);
    assert.deepEqual(checkQuestions([q], f([])), []);
  }
  const list = restOutdated([by('q0001'), no], f([]));
  assert.deepEqual(list.map(q => q.status), ['ok', 'rest']);
  assert.equal(dayQuestions({ questions: list, schedule: { days: { '2026-12-28': ['q0008'] }, super: {} } }, '2026-12-28')[0].q.id, 'q0001');
  assert.equal(zukan({ log: [{ k: '2026-12-28', q: 'q0008' }] }, list).length, 1);
});

test('シーズンが変わって試合の記録が過去のほうに移っても、点検は通る', () => {
  const m = facts.matches.find(x => String(x.round) === String(goal.round)), [y, mo, d] = m.date.split('-').map(Number);
  const q = { ...by('q0003'), q: `${y}年${mo}月${d}日の見本` };
  const moved = { ...facts, matches: [{ ...m, date: '2028-01-01', gf: '9' }], goals: [], history: [{ ...m, id: 'j2/x' }], historyGoals: facts.goals.filter(g => String(g.round) === String(goal.round) && g.team === '宮崎').map(g => ({ ...g, id: 'j2/x' })) };
  assert.deepEqual(checkQuestions([q], facts), []);
  assert.deepEqual(checkQuestions([q], moved), []);
  assert.match(checkQuestions([{ ...q, answer: 1 }], moved).join(), /得点者/);
});

test('出題表：確認ずみの問題だけを、難しさの順に出す。同じ型は、同じ日・次の日に続けない', { skip }, () => {
  const { schedule } = real, by = id => real.questions.find(q => q.id === id);
  const days = Object.entries(schedule.days);
  days.forEach(([, ids], i) => {
    assert.deepEqual(ids.map(id => by(id).level), ['easy', 'normal', 'hard']);
    const near = [...ids, ...(days[i - 1]?.[1] || [])].map(id => by(id).type);
    assert.equal(new Set(near).size, near.length);
  });
  for (const [d, id] of Object.entries(schedule.super)) { assert.equal(superDay(d), d); assert.equal(by(id).level, 'super'); }
  for (const id of [...days.flatMap(x => x[1]), ...Object.values(schedule.super)]) assert.ok(['ok', 'void', 'off'].includes(by(id).status));
});

test('出題表づくり：試合の前日と当日は応援向き、once は1回だけ、過去は変えない', () => {
  const q = (id, level, type, o = {}) => ({ id, level, type, status: 'ok', ...o });
  const qs = [q('a', 'easy', '1'), q('b', 'easy', '2', { cheer: true }), q('c', 'easy', '3', { once: true }), q('z', 'easy', '9', { status: 'draft' }), q('d', 'normal', '4'), q('e', 'normal', '5'), q('f', 'hard', '6'), q('g', 'hard', '7')];
  const p = makePlan({ questions: qs, matchDays: ['2027-02-14'], from: '2027-02-13', to: '2027-02-20', old: { days: { '2027-02-12': ['a', 'd', 'f'], '2027-02-13': ['x', 'x', 'x'] }, super: {} } });
  assert.deepEqual(p.days['2027-02-12'], ['a', 'd', 'f']);
  assert.equal(p.days['2027-02-13'][0], 'b');
  const all = Object.values(p.days).flat();
  assert.equal(all.filter(x => x === 'c').length, 1);
  assert.ok(!all.includes('z'));
});

test('その日の問題：3問、土日は超難問も。出題表にない日や外した問題は、確認ずみの問題で埋める', () => {
  const data = { questions, schedule };
  assert.equal(dayQuestions(data, '2026-12-28').length, 3);
  const sat = dayQuestions(data, '2027-01-02'), sun = dayQuestions(data, '2027-01-03');
  assert.equal(sat.length, 4);
  assert.deepEqual([sun[3].k, sun[3].q.id], ['2027-01-02', sat[3].q.id]);
  assert.equal(dayQuestions(data, '2030-01-01').length, 3);
  const cut = { questions: questions.filter(q => q.id !== 'q0001'), schedule };
  const fill = dayQuestions(cut, '2026-12-28')[0].q;
  assert.deepEqual([fill.level, fill.status], ['easy', 'ok']);
  assert.notEqual(fill.id, 'q0001');
});

test('日本時間の0時に切りかわる', () => {
  assert.equal(jstDay(Date.parse('2026-12-28T14:59:59Z')), '2026-12-28');
  assert.equal(jstDay(Date.parse('2026-12-28T15:00:00Z')), '2026-12-29');
});

test('記録：1問1回・スタンプは1日1個・おさらいは累計に数えない・全員正解はあとから効く', () => {
  const r = fresh(), a = (k, id, c, h) => answer(r, { k, q: by(id), c, h, day: k, titles });
  assert.equal(a('2026-12-28', 'q0001', 0, false).stamp, true);
  assert.equal(a('2026-12-28', 'q0001', 1, false).stamp, false);
  assert.equal(r.log.length, 1);
  assert.equal(a('2026-12-28', 'q0003', 0, true).stamp, false);
  a('2026-12-28', 'q0005', 2, false);
  assert.deepEqual(totals(r, questions), { right: 2, clean: 1, hard: 0 });
  assert.equal(isAgain(r, '2026-12-30', 'q0001'), true);
  a('2026-12-30', 'q0001', 0, false); a('2026-12-30', 'q0005', 0, false);
  assert.deepEqual(totals(r, questions), { right: 2, clean: 1, hard: 0 });
  const fixed = questions.map(q => (q.id === 'q0005' ? { ...q, status: 'void' } : q));
  assert.equal(outcome(r.log[2], fixed[4]), 'n');
  assert.equal(totals(r, fixed).hard, 1);
  assert.equal(zukan(r, questions).length, 3);
  assert.deepEqual(parse(JSON.stringify(r)), r);
});

test('称号：スタンプ7個ごとに1つ、重ならず、20個で終わり', () => {
  assert.equal(titles.length, 20);
  assert.equal(new Set(titles.map(t => t.name)).size, 20);
  const r = fresh();
  for (let i = 1; i <= 150; i++) { r.days.push(addDays('2026-01-01', i)); award(r, titles, 'd'); assert.equal(r.titles.length, Math.min(20, Math.floor(i / 7))); }
  assert.equal(new Set(r.titles.map(t => t.id)).size, 20);
});

test('控え：書き出して、消えた記録に戻せる。いまの記録には足し合わせ、減らさない', () => {
  const day = '2027-03-01', r = fresh();
  for (let i = 0; i < 15; i++) answer(r, { k: addDays('2027-01-01', i), q: questions[i % 7], c: i % 4, h: i % 2, day: addDays('2027-01-01', i), titles });
  const text = backup(r), none = fresh();
  assert.deepEqual(restore(none, readBackup(text, day), titles, day), { stamps: 15, facts: 7 });
  assert.deepEqual(none, r);
  assert.deepEqual(restore(none, readBackup(text, day), titles, day), { stamps: 0, facts: 0 });   // 2回戻しても増えない
  assert.deepEqual(none, r);
  // 消えたあとに遊んだ分も残る。日付の順にならび、称号は7個に1つのまま重ならない
  const now = fresh();
  for (let i = 0; i < 7; i++) answer(now, { k: addDays('2027-02-01', i), q: questions[0], c: 0, h: 0, day: addDays('2027-02-01', i), titles });
  const mine = now.titles[0].id;
  restore(now, readBackup(text, day), titles, day);
  assert.equal(now.days.length, 22); assert.equal(now.log.length, 22); assert.equal(now.titles.length, 3);
  assert.equal(new Set(now.titles.map(t => t.id)).size, 3); assert.ok(now.titles.some(t => t.id === mine));
  assert.deepEqual(now.log.map(l => l.k), now.log.map(l => l.k).sort());
});

test('控え：ちがうファイル・こわれた中身・先の日付は入れない', () => {
  const day = '2027-03-01', ok = { app: 'tegesta-quiz', v: 1, days: ['2027-01-01'], log: [], titles: [] }, read = o => readBackup(JSON.stringify({ ...ok, ...o }), day);
  assert.ok(read({}));
  for (const s of ['', '{', 'null', '[]', '{"v":1,"days":["2027-01-01"]}']) assert.equal(readBackup(s, day), null);
  for (const o of [{ app: 'x' }, { v: 2 }, { v: '<b>' }, { days: [] }, { days: ['2027-02-30', '2027-13-01', '2028-01-01', 5, null] }]) assert.equal(read(o), null);
  const l = { k: '2027-01-01', q: 'q0001', lv: 'easy', c: 0, h: 0, r: 'n' };
  assert.deepEqual(read({ log: [{ ...l, z: 1 }, { ...l, q: '<img>' }, { ...l, c: 9 }, { ...l, k: '2028-01-01' }, { ...l, lv: 'x' }, { ...l, r: 'z' }, null], titles: [null, { id: 5, d: day }, { id: 'nai', d: day }] }).log, [l]);
  const r = fresh(); restore(r, read({ days: Array.from({ length: 7 }, (_, i) => addDays('2027-01-01', i)), titles: [{ id: 'nai', d: day }] }), titles, day);
  assert.ok(titles.some(t => t.id === r.titles[0].id));
});

test('こわれた記録でも遊べる。出典のリンクは公式だけ', () => {
  for (const s of [null, '', '{', '[]', '{"v":1,"days":5,"log":[null]}']) { const r = parse(s); assert.deepEqual([r.days, r.log, r.titles], [[], [], []]); }
  assert.ok(sourceUrl('https://jfa.jp/match/')); assert.ok(sourceUrl('https://www.jleague.jp/club/'));
  assert.equal(sourceUrl('javascript:alert(1)'), ''); assert.equal(sourceUrl('https://evil.jp/jfa.jp/'), '');
});

test('ページに入れるのは小さな一覧だけ。問題の文は、公開する分だけを25問ずつのファイルに分ける', () => {
  const src = fs.readFileSync('src/quiz/data.js', 'utf8');
  assert.match(src, /\['ok', 'void'\]\.includes\(q\.status\)/);
  assert.doesNotMatch(fs.readFileSync('src/quiz/quiz.astro', 'utf8'), /quizData\(\)(?!\.page)/);
});

test('出題表づくり：同じ試合の問題は、2週間あける', () => {
  const q = (id, level, type, about) => ({ id, level, type, about, status: 'ok' });
  const list = ['easy', 'normal', 'hard'].flatMap((lv, i) => [0, 1, 2, 3].map(n => q(`${lv}${n}`, lv, `${i}${n}`, n < 2 ? 'g1' : `x${i}${n}`)));
  const { days } = makePlan({ questions: list, from: '2027-01-04', to: '2027-01-05' });
  const used = Object.values(days).flat().map(id => list.find(x => x.id === id).about).filter(a => a === 'g1');
  assert.ok(used.length <= 1);
});

test('出題表づくり：試合の記録ではない問題を、かためずに期間の終わりまで散らす', () => {
  const list = ['easy', 'normal', 'hard'].flatMap(lv => Array.from({ length: 40 }, (_, n) => ({ id: `${lv}${100 + n}`, level: lv, type: `${lv}${n % 5}`, genre: lv !== 'hard' && n < 13 ? '選手' : '試合の記録', status: 'ok' })));
  const { days } = makePlan({ questions: list, from: '2027-01-04', to: '2027-02-02' });   // 30日に26問
  const n = Object.values(days).map(ids => ids.filter(id => list.find(q => q.id === id).genre === '選手').length);
  assert.equal(Math.max(...n), 1);
  assert.equal(n[0], 1);   // はじまりの日
  assert.equal(n.filter(x => !x).length, 4);
  assert.ok(!n.some((x, i) => !x && n[i - 1] === 0));
});

test('本番に出すスイッチ：QUIZ_OPEN が空なら何も出ない。日付を入れるとまとめて出て、カードは出ない', () => {
  const run = env =>
    JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', `
      const { SITE } = await import('./src/config/site.js'); const { default: cfg } = await import('./astro.config.mjs');
      const { NAV } = await import('./src/config/nav.js'); const { i18nData } = await import('./src/lib/i18n-data.js'); const { OG_PAGES } = await import('./src/lib/og.js');
      const added = []; for (const i of cfg.integrations.flat()) if (/^(card|quiz)-pages$/.test(i.name)) await i.hooks['astro:config:setup']({ injectRoute: r => added.push(r.pattern) });
      console.log(JSON.stringify({ quiz: SITE.quiz, added, menu: NAV.filter(n => ['quiz', 'card'].includes(n.id)).map(n => n.id), dict: '今日のクイズ' in i18nData().dict, og: 'quiz' in OG_PAGES }))`],
      { env: { ...process.env, PUBLIC_TEGESTA_TEST: '', PUBLIC_QUIZ_OPEN: '', ...env }, encoding: 'utf8' }));
  const open = !!run({}).quiz;   // 公開したあとは、いつも出ている
  if (!open) assert.deepEqual(run({}), { quiz: false, added: [], menu: [], dict: false, og: false });
  assert.deepEqual(run({ PUBLIC_QUIZ_OPEN: '2027-01-05' }), { quiz: true, added: ['/quiz', '/quiz/q/[n].json'], menu: ['quiz'], dict: true, og: true });
});

test('問題の置き場所：暗号は鍵で元にもどり、ちがう鍵や書きかえでは開かない。読める形の問題を git に入れない', () => {
  const key = Buffer.alloc(32, 1), data = { questions, schedule }, box = seal(data, key);
  assert.deepEqual(unseal(box, key), data);
  assert.ok(!box.includes('見本'));
  assert.throws(() => unseal(box, Buffer.alloc(32, 2)));
  const cut = Buffer.from(box); cut[cut.length - 1] ^= 1;
  assert.throws(() => unseal(cut, key));
  for (const f of ['questions', 'schedule']) assert.ok(!fs.existsSync(`src/quiz/${f}.json`), `src/quiz/${f}.json は private/quiz/ に置く`);
});
