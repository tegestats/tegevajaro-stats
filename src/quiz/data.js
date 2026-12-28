// クイズのデータをページ用にまとめる（ビルド時）。点検に落ちたらビルドを止め、確認していない問題（draft・off）は入れない
import questions from './questions.json';
import schedule from './schedule.json';
import titles from './titles.json';
import { readCsv } from '../lib/data.js';
import { quizFacts, checkQuestions } from './plan.js';
export function quizData() {
  const bad = checkQuestions(questions, quizFacts(readCsv));
  if (bad.length) throw new Error('クイズの問題に直すところがある\n' + bad.join('\n'));
  return { questions: questions.filter(q => ['ok', 'void'].includes(q.status)).map(({ fact, checked, type, cheer, ...q }) => q), schedule, titles };
}
