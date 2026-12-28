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
  const { historyGoals = [], matches = [], history = [], goals = [], profiles = [] } = facts;
  // fact の試合：round＝今季のリーグ戦の節、match＝過去の試合の id。テゲバのゴールを時間の順に並べる
  const game = f => (f.round
    ? { m: matches.find(x => String(x.round) === String(f.round)), g: goals.filter(x => String(x.round) === String(f.round) && x.team === '宮崎') }
    : { m: history.find(x => x.id === f.match), g: historyGoals.filter(x => x.id === f.match) });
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
    const right = q.choices[q.answer], { m, g } = game(f);
    if (f.goal && norm(g[f.goal - 1]?.scorer || '') !== norm(right)) no('得点者が試合記録と合わない');
    if (f.minute && norm(g[f.minute - 1]?.time || minuteText(g[f.minute - 1]?.minute)) !== norm(right)) no('得点の時間が試合記録と合わない');
    if (f.venue && norm(m?.venue || '') !== norm(right)) no('会場が試合記録と合わない');
    if (f.opponent && (norm(m?.opponent || '') !== norm(right) || Number(m.gf) <= Number(m.ga))) no('対戦相手が試合記録と合わない');
    if (f.score && (!m || `${m.gf}-${m.ga}` !== right)) no('スコアが試合記録と合わない');
    if (f.attendance) {
      const d = f.attendance.map(a => Math.abs(a - Number(m?.attendance)));
      if (!m || d.filter(x => x === Math.min(...d)).length !== 1 || d.indexOf(Math.min(...d)) !== q.answer) no('入場者数が試合記録と合わない');
    }
    // where：選手名鑑でこの条件に合うのが、4択の中で正解の1人だけか（誕生日は「-月-日」で終わるかを見る）
    if (f.where) {
      const hit = q.choices.filter(c => { const p = profiles.find(x => x.name === c); return p && Object.entries(f.where).every(([k, v]) => (k === 'birth' ? String(p[k]).endsWith(v) : String(p[k]) === v)); });
      if (hit.length !== 1 || hit[0] !== right || q.choices.some(c => !profiles.some(p => p.name === c))) no('選手名鑑と合わない');
    }
    if (f.no && f.player && right !== `${profiles.find(p => p.name === f.player)?.no}番`) no('背番号が選手名鑑と合わない');
    if (f.birthplace && f.player && (profiles.find(p => p.name === f.player)?.birthplace !== f.birthplace || !right.startsWith(f.birthplace))) no('出身地が選手名鑑と合わない');
    if (f.height && (String(profiles.find(p => p.name === f.player)?.height) !== String(f.height) || right !== `${f.height}cm`)) no('身長が選手名鑑と合わない');
  }
  return bad;
}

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
