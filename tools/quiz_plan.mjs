// クイズの出題表を作り、問題といっしょに暗号（src/quiz/vault.enc）にしまう：npm run quiz:plan [-- 日数 [はじめの日]]
// 手元の private/quiz/ を使う。なければ先に npm run quiz:open
// もう出した日と今日の分は変えず、明日から先だけ作り直す。問題を足した・外した・日程が変わったときに流す（docs/quiz.md）
import { readCsv } from '../src/lib/data.js';
import { jstDay, addDays } from '../src/quiz/core.js';
import { quizFacts, checkQuestions, makePlan, restOutdated } from '../src/quiz/plan.js';
import { readOpen, save } from './quiz_vault.mjs';
const data = readOpen();
if (!data) { console.error('private/quiz/ に問題がない。先に npm run quiz:open'); process.exit(1); }
const { questions } = data;
const facts = quizFacts(readCsv), bad = checkQuestions(questions, facts), live = restOutdated(questions, facts);
if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
// はじめの日（2027-01-05 など）を付けると、それまでの出題表を捨てて、その日から新しく作る（本番に出すときの1回だけ。遊び始めの日に、クラブの基本の問題が来るように）
const start = process.argv[3], today = jstDay();
if (start && (!/^\d{4}-\d{2}-\d{2}$/.test(start) || start < today)) { console.error('はじめの日は、今日より後の日付（2027-01-05 の形）で'); process.exit(1); }
const old = start ? { days: {}, super: {} } : data.schedule;
const from = start || (old.days[today] ? addDays(today, 1) : today), to = addDays(from, Number(process.argv[2]) || 60);
const plan = makePlan({ questions: live, old, from, to, matchDays: [...readCsv('fixtures'), ...readCsv('matches')].map(m => m.date).filter(Boolean) });
save({ questions, schedule: plan });
const rest = live.filter(q => q.status === 'rest');
if (rest.length) console.log(`いまの選手名鑑と合わないので、出さない問題：${rest.length}問（${rest.slice(0, 10).map(q => q.id).join('・')}${rest.length > 10 ? ' ほか' : ''}）`);
console.log(`${from} から ${to} までの出題表を作りました（確認ずみ ${questions.filter(q => q.status === 'ok').length}問）`);
