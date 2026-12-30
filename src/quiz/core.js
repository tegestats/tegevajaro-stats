// クイズの計算（ブラウザ・ビルド・テストで共用）。画面のことは main.js、くわしくは docs/quiz.md
// 記録は1つのまとまり（localStorage の tg:quiz）。あとでテゲサポカードに引きつげるよう、版番号 v を持つ
//   { v:1, days:['2026-12-28',…]（スタンプの日）, log:[{k,q,lv,c,h,r}], titles:[{id,d}] }
//   k＝出題の日（超難問は土曜の日付）、q＝問題の id、lv＝難しさ、c＝選んだ選択肢（questions.json の並びの番号）、h＝ヒントを見たら1、r＝そのときの結果
export const KEY = 'tg:quiz';
export const VERSION = 1;
export const LEVELS = ['easy', 'normal', 'hard'];
export const PER_TITLE = 7;
export const MARKS = [30, 100, 200, 365];

export const jstDay = (ms = Date.now()) => new Date(ms + 9 * 36e5).toISOString().slice(0, 10);
export const addDays = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
export const weekday = d => new Date(Date.parse(d)).getUTCDay();
/** 超難問の日付（土曜の日付。日曜は前の日）。平日は空 */
export const superDay = d => ({ 6: d, 0: addDays(d, -1) }[weekday(d)] || '');

// 出題表にない日（表の期限が切れた・問題を外した）は、確認ずみの問題を日付の順番で回す。全員に同じ問題が出る
const fallback = (qs, lv, k) => {
  const pool = qs.filter(q => q.level === lv && q.status === 'ok' && !q.once);
  return pool.length ? pool[Math.floor(Date.parse(k) / 864e5 / (lv === 'super' ? 7 : 1)) % pool.length] : null;
};

/** その日の問題 [{ k, lv, q }]（やさしい→ふつう→難問→土日は超難問） */
export function dayQuestions({ questions, schedule }, d) {
  const by = new Map(questions.map(q => [q.id, q]));
  const get = id => { const q = by.get(id); return q?.status === 'rest' ? null : q; };   // rest＝名鑑と合わなくなったので、もう出さない（図鑑には残る）
  const out = LEVELS.map((lv, i) => ({ k: d, lv, q: get(schedule.days[d]?.[i]) || fallback(questions, lv, d) }));
  const s = superDay(d);
  if (s) out.push({ k: s, lv: 'super', q: get(schedule.super[s]) || fallback(questions, 'super', s) });
  return out.filter(x => x.q);
}

export const fresh = () => ({ v: VERSION, days: [], log: [], titles: [] });
/** 保存されていた文字を記録にする。こわれていたら新しい記録にする */
export function parse(text) {
  try {
    const r = JSON.parse(text);
    if (!r || typeof r !== 'object') return fresh();
    const arr = x => (Array.isArray(x) ? x : []);
    return { ...r, v: r.v || VERSION, days: arr(r.days).filter(d => typeof d === 'string'), log: arr(r.log).filter(l => l && l.k && l.q), titles: arr(r.titles).filter(t => t && t.id) };
  } catch { return fresh(); }
}

// 控え：記録に印（app）を付けただけのファイル。読むときは、外から来たものとして1つずつ形を確かめる
const APP = 'tegesta-quiz';
export const backup = rec => JSON.stringify({ app: APP, ...rec });
const isDay = d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && addDays(d, 0) === d;
/** 控えの文字を記録にする。クイズの控えでない・新しい版のもの・中身がないものは null。day より先の日付は入れない */
export function readBackup(text, day) {
  let r;
  try { r = JSON.parse(text); } catch { return null; }
  if (r?.app !== APP || !(r.v >= 1 && r.v <= VERSION)) return null;
  const arr = x => (Array.isArray(x) ? x : []), ok = d => isDay(d) && d <= day;
  const days = [...new Set(arr(r.days).filter(ok))].sort();
  const log = arr(r.log).filter(l => l && ok(l.k) && /^q\d{4,6}$/.test(l.q) && [...LEVELS, 'super'].includes(l.lv) && [0, 1, 2, 3].includes(l.c) && ['n', 'h', 'x'].includes(l.r))
    .map(({ k, q, lv, c, h, r: res }) => ({ k, q, lv, c, h: h ? 1 : 0, r: res }));
  const got = arr(r.titles).filter(t => t && typeof t.id === 'string' && ok(t.d)).map(({ id, d }) => ({ id, d }));
  return days.length ? { v: VERSION, days, log, titles: got } : null;
}
/** 控えを、いまの記録に足し合わせる（いまの記録は減らない）。増えたスタンプと豆知識の数を返す */
export function restore(rec, back, titles, day, rand) {
  const n = rec.days.length, m = new Set(rec.log.map(l => l.q)).size, had = new Set(rec.log.map(l => `${l.k} ${l.q}`));
  rec.days = [...new Set([...rec.days, ...back.days])].sort();
  for (const l of back.log) { const key = `${l.k} ${l.q}`; if (!had.has(key)) { had.add(key); rec.log.push(l); } }
  rec.log.sort((a, b) => a.k.localeCompare(b.k));   // 図鑑の並びと「はじめて答えたとき」は、日付の順で決まる
  // 称号は、スタンプ7個に1つの数まで。控えのものを先に戻し、足りない分だけ新しく選ぶ
  for (const t of back.titles) if (rec.titles.length < Math.floor(rec.days.length / PER_TITLE) && titles.some(x => x.id === t.id) && !rec.titles.some(x => x.id === t.id)) rec.titles.push(t);
  award(rec, titles, day, rand);
  return { stamps: rec.days.length - n, facts: new Set(rec.log.map(l => l.q)).size - m };
}

/** 結果：n＝ノーヒント正解・h＝ヒントあり正解・x＝不正解。「全員正解」（status: void）にした問題は、あとからでも正解になる */
export const outcome = (l, q) => (!q ? l.r : q.status === 'void' || l.c === q.answer ? (l.h ? 'h' : 'n') : 'x');
export const findLog = (rec, k, id) => rec.log.find(l => l.k === k && l.q === id);
/** 前に別の日に答えた問題（おさらい）か */
export const isAgain = (rec, k, id) => { const f = rec.log.find(l => l.q === id); return !!f && f.k !== k; };

/** 累計。同じ問題は、はじめて答えたときの1回だけ数える */
export function totals(rec, questions) {
  const by = new Map(questions.map(q => [q.id, q])), seen = new Set(), t = { right: 0, clean: 0, hard: 0 };
  for (const l of rec.log) {
    if (seen.has(l.q)) continue;
    seen.add(l.q);
    const q = by.get(l.q), o = outcome(l, q);
    if (o === 'x') continue;
    t.right++;
    if (o === 'n') t.clean++;
    if (q?.level === 'hard' || q?.level === 'super') t.hard++;
  }
  return t;
}

/** スタンプの数に足りない称号を、重複なしのランダムで足す。もらった称号を返す */
export function award(rec, titles, d, rand = Math.random) {
  const got = [];
  while (rec.titles.length < Math.min(Math.floor(rec.days.length / PER_TITLE), titles.length)) {
    const left = titles.filter(t => !rec.titles.some(x => x.id === t.id));
    if (!left.length) break;
    const t = left[Math.floor(rand() * left.length)];
    rec.titles.push({ id: t.id, d });
    got.push(t);
  }
  return got;
}

/** 答えを記録する。1問1回だけ（もう答えていたら何もしない）。day＝スタンプを押す日 */
export function answer(rec, { k, q, c, h, day, titles, rand }) {
  if (findLog(rec, k, q.id)) return { stamp: false, titles: [], mark: 0 };
  const l = { k, q: q.id, lv: q.level, c, h: h ? 1 : 0 };
  l.r = outcome(l, q);
  rec.log.push(l);
  const stamp = !rec.days.includes(day);
  if (stamp) { rec.days.push(day); rec.days.sort(); }
  return { stamp, titles: award(rec, titles, day, rand), mark: stamp && MARKS.includes(rec.days.length) ? rec.days.length : 0 };
}

/** 図鑑：答えた問題（新しい順・重なりなし） */
export const zukan = (rec, questions) => {
  const by = new Map(questions.map(q => [q.id, q]));
  return [...new Set(rec.log.map(l => l.q))].map(id => by.get(id)).filter(Boolean).reverse();
};

/** 出典へのリンク：公式（Jリーグ・JFA・クラブ）だけ */
export const sourceUrl = u => (/^https:\/\/(((www|aboutj)\.)?jleague\.jp|data\.j-league\.or\.jp|(www\.)?jfa\.jp|(www\.)?tegevajaro\.com)\/[^\s<>"']*$/.test(u || '') ? u : '');
