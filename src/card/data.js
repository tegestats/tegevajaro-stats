// テゲサポカードのページに渡す、試合と選手のデータ（ビルド時。今ある CSV から作る）
import { loadHistory } from '../lib/clubhistory.js';
import { readCsv } from '../lib/data.js';
import { dayOf } from '../lib/cardcore.js';
import { SITE } from '../config/site.js';

/** グッズの一覧（src/data/goods.csv）。blind：中身を選べない商品（「ゆずれる・さがしてる」の対象）、players：[[選手の番号, 名前]]。ready：選手別なのに昔のシーズンで、選手の一覧がまだないものは false */
export function loadGoods() {
  const rows = readCsv('goods'), now = Math.max(...rows.map(g => Number(g.season.slice(0, 4)) || 0));
  return rows.map(g => { const players = g.players ? g.players.split(';').map(x => { const i = x.indexOf(':'); return [Number(x.slice(0, i)), x.slice(i + 1)]; }) : [], by = g.by_player === 'yes';
    return { id: Number(g.id), name: g.name, season: g.season, kind: g.kind, blind: g.choose === 'no', by, players: g.choose === 'no' ? players : [], ready: !by || players.length > 0 || !g.season || Number(g.season.slice(0, 4)) >= now }; }).reverse();
}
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
  return { matches: list, seasons: seasons.map(s => ({ id: s.season, label: s.season === '2026特別' ? '2026 百年構想リーグ' : s.label })).reverse(), season: Number(String(now.label).slice(0, 4)), seasonLabel: now.label, players };
}
