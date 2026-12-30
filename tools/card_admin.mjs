// テゲサポカードの運営用（docs/card.md）。数を見る・通報されたカードを1枚だけ見る・止める・戻す
//   npm run card:stats ／ npm run card:show 報告番号 理由 ／ npm run card:stop 報告番号 理由 ／ npm run card:start 報告番号 理由
// 名前や友達関係の一覧を出す機能は作らない。見た・止めた記録は card_views に残る
// 本番のデータベースを見る。テスト用を見るときは CARD_ENV=test を前に付ける（docs/card.md）
import { OTHERS } from '../src/lib/cardfind.js';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { STAT_SQL, statDays, statLines } from '../worker-card/src/report.js';
import { isReportNo } from '../src/lib/cardcore.js';
import { penText } from './pen_text.mjs';
import { MATCH_DAYS } from '../src/lib/carddays.js';

const TARGET = process.env.CARD_ENV === 'test' ? ['test-tegesta-card-db', '--env', 'test'] : ['tegesta-card-db', '--env', 'production'];
const lit = v => `'${String(v).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/'/g, "''")}'`;
const run = (sql, ...args) => {
  const q = sql.replace(/\?(\d)/g, (_, i) => lit(args[i - 1]));
  const out = execFileSync('npx', ['--yes', 'wrangler@4.150.0', 'd1', 'execute', ...TARGET, '--remote', '--json', '--command', q], { cwd: 'worker-card', encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
  return JSON.parse(out.slice(out.indexOf('[')))[0].results;
};
const [cmd, no, ...why] = process.argv.slice(2), rid = String(no || '').trim().toUpperCase(), reason = why.join(' ').trim();
if (cmd === 'stats') {
  const [d7, d30] = statDays();
  console.log(statLines(run(STAT_SQL.now, d7, d30)[0], run(STAT_SQL.daily, d30), MATCH_DAYS, d30).join('\n'));
} else if (['show', 'stop', 'start'].includes(cmd)) {
  if (!isReportNo(rid) || !reason) { console.error(`使い方：npm run card:${cmd} ABCDE-FGHIJ 理由（理由は記録に残ります）`); process.exit(1); }
  run('INSERT INTO card_views (at, rid, what, reason) VALUES (?1, ?2, ?3, ?4)', new Date().toISOString(), rid, cmd, reason.slice(0, 200));
  if (cmd !== 'show') run('UPDATE cards SET status = ?1 WHERE rid = ?2', cmd === 'stop' ? 'stopped' : 'ok', rid);
  // 鍵・友達・メモは取り出さない
  const [c] = run("SELECT status, created_day, used_day, json_extract(data, '$.name') AS name, json_extract(data, '$.bio') AS bio, json_extract(data, '$.oshi.no') AS oshi, json_extract(data, '$.oshi.id') AS oshiId, json_extract(data, '$.style') AS style, json_extract(data, '$.acc.x') AS x, json_extract(data, '$.acc.ig') AS ig, json_extract(data, '$.acc.web') AS web, json_extract(data, '$.sign') AS sign, json_extract(data, '$.show') AS show FROM cards WHERE rid = ?1 LIMIT 1", rid);
  if (!c) { console.log('この報告番号のカードは見つかりませんでした（まだ保存していないか、消したカードです）'); process.exit(0); }
  const O = JSON.parse(fs.readFileSync('src/card/options.json', 'utf8'));
  const name = (l, id) => l.find(x => x.id === id)?.name || 'なし';
  const show = JSON.parse(c.show || '{}'), off = k => (show[k] === false ? '（見せない設定）' : '');
  console.log([`状態：${c.status === 'ok' ? '使える' : '止めている'}`, `作った日：${c.created_day}／最後に使った日：${c.used_day}`, `名前：${c.name}`, `自己紹介：${c.bio || 'なし'}`, `推しの背番号：${OTHERS.find(x => x.id === c.oshiId)?.name || (c.oshi === 0 ? '箱推し' : c.oshi ?? 'なし')}`,
    `応援スタイル：${typeof c.style === 'string' ? c.style : name(O.styles, c.style)}`,
    `X：${c.x ? `@${c.x}${off('acc')}` : 'なし'}`, `Instagram：${c.ig ? `@${c.ig}${off('acc')}` : 'なし'}`, `Webサイト：${c.web ? `${c.web}${off('acc')}` : 'なし'}`, `サイン：${c.sign ? `${off('sign')}\n${penText(c.sign)}` : 'なし'}`].join('\n'));
}
