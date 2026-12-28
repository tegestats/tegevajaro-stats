// クイズの出題表（src/quiz/schedule.json）を作る：npm run quiz:plan [-- 日数]
// もう出した日と今日の分は変えず、明日から先だけ作り直す。問題を足した・外した・日程が変わったときに流す（docs/quiz.md）
import fs from 'node:fs';
import { readCsv } from '../src/lib/data.js';
import { jstDay, addDays } from '../src/quiz/core.js';
import { checkQuestions, makePlan } from '../src/quiz/plan.js';
const P = 'src/quiz/schedule.json';
const questions = JSON.parse(fs.readFileSync('src/quiz/questions.json', 'utf8'));
const bad = checkQuestions(questions, { historyGoals: readCsv('history_goals'), matches: readCsv('matches') });
if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
const old = fs.existsSync(P) ? JSON.parse(fs.readFileSync(P, 'utf8')) : { days: {}, super: {} };
const today = jstDay(), from = old.days[today] ? addDays(today, 1) : today, to = addDays(today, Number(process.argv[2]) || 60);
const plan = makePlan({ questions, old, from, to, matchDays: [...readCsv('fixtures'), ...readCsv('matches')].map(m => m.date).filter(Boolean) });
fs.writeFileSync(P, '{\n"days": {\n' + Object.entries(plan.days).map(([d, i]) => `"${d}": ${JSON.stringify(i)}`).join(',\n') + '\n},\n"super": ' + JSON.stringify(plan.super, null, 1) + '\n}\n');
console.log(`${from} から ${to} までの出題表を作りました（確認ずみ ${questions.filter(q => q.status === 'ok').length}問）`);
