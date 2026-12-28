// クイズの出題表を作り、問題といっしょに暗号（src/quiz/vault.enc）にしまう：npm run quiz:plan [-- 日数]
// 手元の private/quiz/ を使う。なければ先に npm run quiz:open
// もう出した日と今日の分は変えず、明日から先だけ作り直す。問題を足した・外した・日程が変わったときに流す（docs/quiz.md）
import { readCsv } from '../src/lib/data.js';
import { jstDay, addDays } from '../src/quiz/core.js';
import { quizFacts, checkQuestions, makePlan } from '../src/quiz/plan.js';
import { readOpen, save } from './quiz_vault.mjs';
const data = readOpen();
if (!data) { console.error('private/quiz/ に問題がない。先に npm run quiz:open'); process.exit(1); }
const { questions, schedule: old } = data;
const bad = checkQuestions(questions, quizFacts(readCsv));
if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
const today = jstDay(), from = old.days[today] ? addDays(today, 1) : today, to = addDays(today, Number(process.argv[2]) || 60);
const plan = makePlan({ questions, old, from, to, matchDays: [...readCsv('fixtures'), ...readCsv('matches')].map(m => m.date).filter(Boolean) });
save({ questions, schedule: plan });
console.log(`${from} から ${to} までの出題表を作りました（確認ずみ ${questions.filter(q => q.status === 'ok').length}問）`);
