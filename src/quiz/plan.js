// 問題の点検と、出題表づくり（ビルド・テスト・tools/quiz_plan.mjs で使う。ブラウザには入らない）
import { LEVELS, addDays, weekday, sourceUrl } from './core.js';

const LV = [...LEVELS, 'super'];
const STATUS = ['draft', 'ok', 'void', 'off'];   // 確認まち・確認ずみ・全員正解・外した
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const norm = s => String(s).normalize('NFKC').replace(/\s+/g, '').toLowerCase();

// 得点の分（45+2・77 など）を、問題の書き方（前半45+2分・後半32分）にする
const minuteText = t => { const [, a, b = ''] = String(t).match(/^(\d+)(\+\d+)?$/) || []; return !a ? '' : a <= 45 ? `前半${a}${b}分` : a <= 90 ? `後半${a - 45}${b}分` : `${a}分`; };

/** 公開できない問題の理由を並べる（空ならOK）。facts があれば、公式の試合記録（CSV）とも突き合わせる */
export function checkQuestions(list, facts = {}) {
  const { historyGoals = [], matches = [], history = [], goals = [] } = facts;
  // fact の試合：round＝リーグ戦の節、match＝過去の試合の id。テゲバのゴールを時間の順に並べる
  // round は問題文の日付も合うものだけ。シーズンが変わって記録が history に移ったら、日付でそちらを見る
  const dayOf = q => { const [, y, m, d] = q.q.match(/(\d{4})年(\d+)月(\d+)日/) || []; return y && `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`; };
  const game = q => {
    const f = q.fact, day = dayOf(q);
    const now = f.round && matches.find(x => String(x.round) === String(f.round) && (!day || x.date === day));
    if (now) return { m: now, g: goals.filter(x => String(x.round) === String(f.round) && x.team === '宮崎') };
    const m = history.find(x => (f.match ? x.id === f.match : day && x.date === day));
    return { m, g: historyGoals.filter(x => x.id === (f.match || m?.id)) };
  };
  const bad = [], ids = new Set(), texts = new Set();
  for (const q of list) {
    const no = m => bad.push(`${q.id}：${m}`);
    if (ids.has(q.id)) no('id が重なっている'); ids.add(q.id);
    if (texts.has(norm(q.q))) no('同じ問題文がある'); texts.add(norm(q.q));
    if (!LV.includes(q.level)) no('難しさがない');
    if (!STATUS.includes(q.status)) no('確認状態がない');
    for (const f of ['genre', 'type', 'q', 'hint', 'title', 'trivia']) if (!q[f]) no(`${f} がない`);
    if (!DATE.test(q.checked || '')) no('確認日がない');
    if (!q.sources?.length || q.sources.some(s => !s.name || !sourceUrl(s.url))) no('公式の出典がない');
    if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer > 3) no('正解が1つに決まっていない');
    for (const [n, x] of [['日本語', q], ['英語', q.en]]) {
      if (!x) { no('英語がない'); continue; }
      if (x.choices?.length !== 4 || x.choices.some(c => !c)) no(`${n}の選択肢が4つない`);
      else if (new Set(x.choices.map(norm)).size !== 4) no(`${n}の選択肢が重なっている`);
      for (const f of ['q', 'hint', 'title', 'trivia']) if (!x[f]) no(`${n}の ${f} がない`);
    }
    if (norm(q.hint || '').includes(norm(q.choices?.[q.answer] || ' '))) no('ヒントに答えが書いてある');
    if (q.once && !/第\d+節/.test(q.q)) no('変わる答えなのに「第◯節時点」がない');
    const f = q.fact;
    if (!f) continue;
    const right = q.choices[q.answer], { m, g } = game(q);
    if (f.goal && norm(g[f.goal - 1]?.scorer || '') !== norm(right)) no('得点者が試合記録と合わない');
    if (f.minute && norm(g[f.minute - 1]?.time || minuteText(g[f.minute - 1]?.minute)) !== norm(right)) no('得点の時間が試合記録と合わない');
    if (f.venue && norm(m?.venue || '') !== norm(right)) no('会場が試合記録と合わない');
    if (f.opponent && (norm(m?.opponent || '') !== norm(right) || Number(m.gf) <= Number(m.ga))) no('対戦相手が試合記録と合わない');
    if (f.score && (!m || `${m.gf}-${m.ga}` !== right)) no('スコアが試合記録と合わない');
    if (f.attendance) {
      const d = f.attendance.map(a => Math.abs(a - Number(m?.attendance)));
      if (!m || d.filter(x => x === Math.min(...d)).length !== 1 || d.indexOf(Math.min(...d)) !== q.answer) no('入場者数が試合記録と合わない');
    }
  }
  return bad;
}

/**
 * 選手名鑑と合わなくなった問題か（退団・背番号の変更など）。合わない問題は status を rest にして、もう出さない。答えた人の図鑑には残る
 * 選手が入れかわるたびにサイトの組み立てが止まらないよう、点検（checkQuestions）とは分けている
 */
export function outdated(q, { profiles = [] } = {}) {
  const f = q.fact || {}, right = q.choices[q.answer], get = n => profiles.find(p => p.name === n);
  const no = q.hint.match(/今の背番号(?:は)?(\d+)/)?.[1];
  if (no && norm(profiles.find(p => String(p.no) === no)?.name || '') !== norm(right)) return true;
  // where：この条件に合うのが、4択の中で正解の1人だけか（誕生日は「-月-日」で終わるかを見る）
  if (f.where) {
    const hit = q.choices.filter(c => { const p = get(c); return p && Object.entries(f.where).every(([k, v]) => (k === 'birth' ? String(p[k]).endsWith(v) : String(p[k]) === v)); });
    if (hit.length !== 1 || hit[0] !== right || q.choices.some(c => !get(c))) return true;
  }
  const p = get(f.player);
  return !!(f.player && !p) || !!(f.no && right !== `${p?.no}番`) || !!(f.birthplace && (p?.birthplace !== f.birthplace || !right.startsWith(f.birthplace))) || !!(f.height && (String(p?.height) !== String(f.height) || right !== `${f.height}cm`));
}
/** 名鑑と合わない問題を rest にした一覧 */
export const restOutdated = (list, facts) => list.map(q => (q.status === 'ok' && outdated(q, facts) ? { ...q, status: 'rest' } : q));

/**
 * 出題表を作る。from より前の日は変えない（もう出した問題はそのまま）
 * matchDays＝試合の日。前日と当日は cheer の問題を優先する。まだ出していない問題が先、足りなければ昔に出したものから再出題（once は再出題しない）
 */
export function makePlan({ questions, matchDays = [], old = { days: {}, super: {} }, from, to }) {
  const by = new Map(questions.map(q => [q.id, q]));
  const keep = o => Object.fromEntries(Object.entries(o).filter(([d]) => d < from));
  const plan = { days: keep(old.days), super: keep(old.super) };
  const last = new Map();   // 問題 → 最後に出した日
  for (const [d, ids] of [...Object.entries(plan.days), ...Object.entries(plan.super).map(([d, id]) => [d, [id]])])
    for (const id of ids) if ((last.get(id) || '') < d) last.set(id, d);
  const about = new Map();   // 試合 → その試合の問題を最後に出した日（答えのヒントになるので、2週間はあける）
  for (const [id, d] of last) { const a = by.get(id)?.about; if (a && (about.get(a) || '') < d) about.set(a, d); }
  const hot = new Set(matchDays.flatMap(d => [d, addDays(d, -1)]));
  const pick = (lv, d, near) => {
    const score = q => (near.includes(q.type) ? 100 : 0) + (about.has(q.about) && about.get(q.about) > addDays(d, -14) ? 50 : 0) + (hot.has(d) && !q.cheer ? 20 : 0) + (last.has(q.id) ? 30 : 0);
    const c = questions.filter(q => q.level === lv && q.status === 'ok' && !(q.once && last.has(q.id)))
      .sort((a, b) => score(a) - score(b) || (last.get(a.id) || '').localeCompare(last.get(b.id) || '') || a.id.localeCompare(b.id))[0];
    if (c) { last.set(c.id, d); if (c.about) about.set(c.about, d); }
    return c;
  };
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const near = (plan.days[addDays(d, -1)] || []).map(id => by.get(id)?.type);
    const ids = [];
    for (const lv of LEVELS) { const q = pick(lv, d, near); if (q) { ids.push(q.id); near.push(q.type); } }
    if (ids.length === LEVELS.length) plan.days[d] = ids;
    if (weekday(d) === 6) { const q = pick('super', d, near); if (q) plan.super[d] = q.id; }
  }
  return plan;
}

/** 点検に使う公式の試合記録と名鑑（readCsv は src/lib/data.js） */
export const quizFacts = readCsv => ({ historyGoals: readCsv('history_goals'), matches: readCsv('matches'), history: readCsv('history_matches'), goals: readCsv('goals_all'), profiles: readCsv('profiles') });
