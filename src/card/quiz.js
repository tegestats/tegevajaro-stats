// クイズの結果を、自分のカードとポスト用の画像に小さく出す（QR・相手のカード・サーバーには入れない。クイズの記録はこのスマホの中だけ）
import { totals } from '../quiz/core.js';
/** info：data.js の quiz（クイズを出さないサイトでは null）、rec：クイズの記録。1問も正解していなければ null（出さない） */
export function quizResult(info, rec) {
  if (!info) return null;
  const { right } = totals(rec, info.all), last = rec.titles.at(-1);
  return right ? { right, title: info.titles.find(t => t.id === last?.id)?.name || '' } : null;
}
