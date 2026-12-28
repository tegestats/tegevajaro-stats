// テゲサポカードのページに渡す、試合と選手のデータ（ビルド時。今ある CSV から作る）
import { loadHistory } from '../lib/clubhistory.js';
import { readCsv } from '../lib/data.js';
import { dayOf } from '../lib/cardcore.js';
import { SITE } from '../config/site.js';
import questions from '../quiz/questions.json' with { type: 'json' };
import titles from '../quiz/titles.json' with { type: 'json' };

export function cardData() {
  const { matches, seasons } = loadHistory();
  const list = matches.map(m => ({ day: dayOf(m.date), opp: m.opponent, ha: m.ha, gf: m.gf, ga: m.ga, s: m.season }));
  const have = new Set(list.map(m => m.day)), now = seasons.at(-1);
  // まだ結果のない試合（試合の日に「行った」を押せるように、日付と相手だけ）
  for (const f of readCsv('fixtures')) if (!have.has(dayOf(f.date))) list.push({ day: dayOf(f.date), opp: f.opponent, ha: f.ha, gf: null, ga: null, s: now.season });
  list.sort((a, b) => a.day - b.day);
  const squad = new Set(readCsv('profiles').map(p => p.name));
  const players = readCsv('players').map(p => ({ id: Number((p.jl_url.match(/player\/(\d+)\//) || [])[1]) || 0, no: Number(p.no), name: p.name, pos: p.pos, off: SITE.notInSquad.includes(p.name) || !squad.has(p.name) }))
    .filter(p => p.id).sort((a, b) => a.no - b.no);
  // クイズの結果に使う分だけ：「全員正解」にした問題（あとから正解に数える）と、称号の名前
  const quiz = SITE.quiz ? { all: questions.filter(q => q.status === 'void').map(({ id, level, status, answer }) => ({ id, level, status, answer })), titles: titles.map(({ id, name }) => ({ id, name })) } : null;
  return { matches: list, seasons: seasons.map(s => ({ id: s.season, label: s.season === '2026特別' ? '2026 百年構想リーグ' : s.label })).reverse(), season: Number(String(now.label).slice(0, 4)), seasonLabel: now.label, players, quiz };
}
