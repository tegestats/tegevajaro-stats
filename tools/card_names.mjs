// テゲサポカード：選手とまちがえやすい名前を止めるための一覧（src/lib/cardnames.js）を profiles.csv から作る
// と、試合の日の一覧（src/lib/carddays.js。交換の数を試合の日ごとに見るため）を作る
// 選手が加入・退団・背番号変更したら `npm run card:names`（tests/card.test.js が作り忘れを知らせる）
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { readCsv } from '../src/lib/data.js';
export const build = () =>
  '// 自動で作るファイル（npm run card:names）。手で直さない\nexport const PLAYERS = [\n' +
  readCsv('profiles')
    .map(p => '  ' + JSON.stringify({ no: p.no, name: p.name, kana: p.kana, romaji: p.romaji }))
    .join(',\n') +
  ',\n];\n';
export const matchDays = () =>
  [...new Set(['history_matches', 'matches', 'fixtures'].flatMap(f => readCsv(f).map(m => m.date)))]
    .filter(d => d >= '2026-12-01')
    .sort();
export const buildDays = () =>
  `// 自動で作るファイル（npm run card:names）。手で直さない\nexport const MATCH_DAYS = ${JSON.stringify(matchDays())};\n`;
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  fs.writeFileSync('src/lib/cardnames.js', build());
  fs.writeFileSync('src/lib/carddays.js', buildDays());
}
