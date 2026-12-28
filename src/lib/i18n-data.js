// 英語表示の辞書をまとめる（ビルド時。/i18n/en.json → src/scripts/i18n.js）
// ・src/i18n/dict-*.json … 文の型 → 英語の型（書き方は src/lib/i18n.js の上）
// ・src/i18n/names.json   … 固有名詞（クラブ・学校・地名など）→ 英語
// ・選手名は profiles.csv の romaji から自動で作る（「茂木 秀」「茂木秀」→「Shu Mogi」、名字だけ「茂木」→「Mogi」）
import { SITE } from '../config/site.js';
import fs from 'node:fs';
import path from 'node:path';
import { readCsv } from './data.js';

const DIR = path.resolve(process.cwd(), 'src/i18n');
const cap = s => s.replace(/(^|[\s-])([a-z])/g, (m, a, b) => a + b.toUpperCase());

export function playerNames() {
  const out = {},
    sur = {};
  for (const p of readCsv('profiles')) {
    const [fam, giv] = String(p.name).split(/\s+/);
    const [rf, ...rg] = String(p.romaji || '')
      .trim()
      .split(/\s+/);
    if (!fam || !rf) continue;
    const en = cap(rg.length ? `${rg.join(' ')} ${rf}` : rf); // 名・名字の順（「松本 ケン チザンガ」→ Ken Chizanga Matsumoto）
    out[p.name] = en;
    out[p.name.replace(/\s+/g, '')] = en;
    if (giv) (sur[fam] ||= new Set()).add(cap(rf));
  }
  // 名字だけ（2文字以上で、ほかの選手と同じ読みのときだけ）
  for (const [f, s] of Object.entries(sur)) if (f.length >= 2 && s.size === 1 && !(f in out)) out[f] = [...s][0];
  return out;
}

export function readJson(f) {
  try {
    return JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
  } catch {
    return {};
  }
}

export function i18nData() {
  const dict = {};
  for (const f of fs
    .readdirSync(DIR)
    .filter(f => /^dict-.*\.json$/.test(f))
    .sort())
    Object.assign(dict, readJson(f));
  // テゲサポカードの文は、テスト用サイトのときだけ入れる（本番の辞書には、公開するときに入れる。docs/card.md）
  if (process.env.PUBLIC_TEGESTA_TEST === '1')
    Object.assign(dict, JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'src/card/dict.json'), 'utf8')));
  // クイズの文は、クイズを出すサイトだけに入れる（docs/quiz.md）
  if (SITE.quiz) {
    const quiz = f => JSON.parse(fs.readFileSync(path.resolve(process.cwd(), `src/quiz/${f}.json`), 'utf8'));
    Object.assign(dict, quiz('dict'), Object.fromEntries(quiz('titles').map(t => [t.name, t.en]))); // 称号の名前は、カードにも出る
  }
  const names = { ...readJson('names.json'), ...playerNames() };
  return { dict, names };
}
