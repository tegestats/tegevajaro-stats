// ほしい！（テゲスタ！にほしい機能・ランキング）：届いた要望をボードに並べる。src/data/wants.json（確認して題名を短くまとめたものだけ）
// 1件の形：{ id: 'w12'（受付の番号。テゲスタ！から出す案は 'w9001' から）, date: 'YYYY-MM-DD'（届いた日）, kind: 'ランキング',
//            title: '短くまとめた題名', nickname: ''（空なら「テゲサポさん」。テゲスタ！の案は by: 'tegesta'）,
//            status: 'idea' | 'making' | 'done', done: 'YYYY-MM-DD'（できた日）, path: 'ranking/'（できたものの場所）, reply: 'ひとこと（任意）' }
// 届いた本文はそのまま載せない（言いまわしや個人のことが混ざるため）。くわしくは docs/wants.md
import fs from 'node:fs';
import path from 'node:path';

// 種類（worker/src/validate.js の WANT_KINDS と同じ並び。tests/wants.test.js でそろっているか確かめる）
export const WANT_KINDS = ['ランキング', 'ページ・機能', '見やすさ', 'その他'];
// 種類ごとの書き方の例（フォームの入力欄に薄く出す）
export const WANT_EXAMPLES = {
  'ランキング': '例：雨の日の試合で点を取っている「雨男」ランキングがほしい',
  'ページ・機能': '例：相手チームとの、これまでの対戦成績がわかるページ',
  '見やすさ': '例：スマホで表の文字を、もう少し大きくしてほしい',
  'その他': '例：こんなのあったら楽しそう、を何でも',
};
export const WANT_STATUS = { idea: '考え中', making: 'つくってます', done: 'できた！' };
export const NICK_DEFAULT = 'テゲサポさん';

export function readWants() {
  let rows = [];
  try { rows = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'src/data/wants.json'), 'utf8')); } catch { rows = []; }
  return rows.filter(r => r && /^w\d{1,5}$/.test(r.id) && /^\d{4}-\d{2}-\d{2}$/.test(r.date) && typeof r.title === 'string' && r.title.trim()
    && WANT_KINDS.includes(r.kind) && r.status in WANT_STATUS);
}

/** 「〇〇さんの声」・「テゲスタ！から」 */
export const fromOf = r => (r.by === 'tegesta' ? 'テゲスタ！から' : `${r.nickname || NICK_DEFAULT}の声`);
