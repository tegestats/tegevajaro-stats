// 更新履歴（src/data/updates.json）のポスト文
import { postText } from './util.js';

const md = s => {
  const [, m, d] = s.split('-').map(Number);
  return `${m}/${d}`;
};

/** 載せる更新（新しい順）。クイズを本番に出すまでは、クイズの項目を外す（用意だけ先にしておけるように） */
export const shownUpdates = (list, quiz) =>
  list
    .map(u => ({ ...u, items: u.items.filter(i => quiz || i.path !== 'quiz/') }))
    .filter(u => u.items.length)
    .sort((a, b) => b.date.localeCompare(a.date));

/** 1日分の更新 → ボタンの名前とポスト文 */
export function updatePost(u) {
  return {
    what: `${md(u.date)}の更新`,
    text: postText(`テゲスタ！を更新しました（${md(u.date)}）`, u.items.map(i => i.text).join('／'), ''),
  };
}
