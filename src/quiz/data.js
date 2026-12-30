// クイズのデータをページ用にまとめる（ビルド時）。点検に落ちたらビルドを止め、確認していない問題（draft・off）は入れない
import titles from './titles.json';
import { readCsv } from '../lib/data.js';
import { quizFacts, checkQuestions, restOutdated } from './plan.js';
import { needVault } from './vault.js';
const PART = 25;   // 1つのファイルに入れる問題の数
const part = q => Math.floor((Number(q.id.slice(1)) - 1) / PART);
// 計算に使う小さな一覧はページに、問題の文は PART 問ずつ別のファイル（/quiz/q/0.json…）に分ける。画面は、使うファイルだけを読む
export function quizData() {
  const { questions, schedule } = needVault();
  const facts = quizFacts(readCsv), bad = checkQuestions(questions, facts);
  if (bad.length) throw new Error('クイズの問題に直すところがある\n' + bad.join('\n'));
  const open = restOutdated(questions.filter(q => ['ok', 'void'].includes(q.status)), facts);
  const parts = {}, genres = [...new Set(open.map(q => q.genre))];
  for (const { fact, checked, type, cheer, about, level, status, answer, once, genre, ...text } of open) (parts[part(text)] ||= []).push(text);
  return { page: { questions: open.map(q => ({ id: q.id, level: q.level, status: q.status, answer: q.answer, p: part(q), g: genres.indexOf(q.genre), ...(q.once && { once: true }) })), genres, schedule, titles }, parts };
}
