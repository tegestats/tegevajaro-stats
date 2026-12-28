// テゲサポカードの控え（docs/card.md）。データベースを取り出し、暗号にして private/card-backup/ に置く。28日より古いものは消す
//   npm run card:backup … 控えを取る ／ npm run card:backup:check … いちばん新しい控えを開いて、手元の空のデータベースに戻せるか確かめる
//   node tools/card_backup.mjs open 出す先.sql … 本当に戻すとき（読める形で書き出す。使い終わったら必ず消す）
// 鍵は ~/.tegesta/card-backup.key（はじめの1回に自動で作る）。控えとは別の場所にも写しておく：なくすと、どの控えも開けない
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const TARGET = ['test-tegesta-card-db', '--env', 'test'],
  DIR = 'private/card-backup',
  KEEP_DAYS = 28,
  KEY = process.env.CARD_BACKUP_KEY || path.join(os.homedir(), '.tegesta', 'card-backup.key');
export function seal(buf, key) {
  const iv = crypto.randomBytes(12),
    c = crypto.createCipheriv('aes-256-gcm', key, iv),
    body = Buffer.concat([c.update(buf), c.final()]);
  return Buffer.concat([Buffer.from('TGC1'), iv, c.getAuthTag(), body]);
}
export function unseal(buf, key) {
  if (buf.subarray(0, 4).toString() !== 'TGC1') throw new Error('控えの形がちがいます');
  const d = crypto.createDecipheriv('aes-256-gcm', key, buf.subarray(4, 16));
  d.setAuthTag(buf.subarray(16, 32));
  return Buffer.concat([d.update(buf.subarray(32)), d.final()]);
}
/** SQL を空のデータベースに流して、中がこわれていないかと件数を見る */
export function tryRestore(sql) {
  const db = new DatabaseSync(':memory:');
  db.exec(sql);
  if (db.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok')
    throw new Error('データベースがこわれています');
  const n = t => db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n,
    bad = db.prepare('SELECT COUNT(*) AS n FROM cards WHERE json_valid(data) = 0').get().n;
  if (bad) throw new Error(`読めないカードが${bad}枚あります`);
  return { cards: n('cards'), friends: n('card_friends'), keys: n('card_keys') };
}
/** 28日より古い控え（名前の日付で見る） */
export const oldOnes = (names, today) =>
  names.filter(
    f =>
      /^card-\d{4}-\d\d-\d\d\.enc$/.test(f) && (Date.parse(today) - Date.parse(f.slice(5, 15))) / 86400e3 > KEEP_DAYS,
  );

function key(make) {
  if (!fs.existsSync(KEY)) {
    if (!make) throw new Error(`鍵がありません（${KEY}）`);
    fs.mkdirSync(path.dirname(KEY), { recursive: true, mode: 0o700 });
    fs.writeFileSync(KEY, crypto.randomBytes(32).toString('hex') + '\n', { mode: 0o600 });
    console.log(`控えの鍵を作りました：${KEY}（パスワード管理アプリなどにも写しておいてください）`);
  }
  return Buffer.from(fs.readFileSync(KEY, 'utf8').trim(), 'hex');
}
const last = () => {
  const l = fs.existsSync(DIR)
    ? fs
        .readdirSync(DIR)
        .filter(f => f.endsWith('.enc'))
        .sort()
    : [];
  if (!l.length) throw new Error('控えがありません');
  return path.join(DIR, l.at(-1));
};
function backup() {
  const k = key(true),
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'card-')),
    out = path.join(tmp, 'x.sql'),
    today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  try {
    execFileSync('npx', ['--yes', 'wrangler@4.150.0', 'd1', 'export', ...TARGET, '--remote', '--output', out], {
      cwd: 'worker-card',
      stdio: ['ignore', 'ignore', 'inherit'],
    });
    const sql = fs.readFileSync(out),
      n = tryRestore(sql.toString()); // 戻せる控えだけを残す
    fs.mkdirSync(DIR, { recursive: true, mode: 0o700 });
    fs.writeFileSync(path.join(DIR, `card-${today}.enc`), seal(sql, k), { mode: 0o600 });
    const gone = oldOnes(fs.readdirSync(DIR), today);
    for (const f of gone) fs.rmSync(path.join(DIR, f));
    console.log(
      `控えを取りました：${DIR}/card-${today}.enc（カード${n.cards}・友達${n.friends}・鍵${n.keys}）${gone.length ? `／古い控えを${gone.length}つ消しました` : ''}`,
    );
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
if (process.argv[1] && import.meta.url === new URL(process.argv[1], 'file:').href) {
  const [cmd, out] = process.argv.slice(2);
  try {
    if (cmd === 'backup') backup();
    else if (cmd === 'check') {
      const f = last(),
        n = tryRestore(unseal(fs.readFileSync(f), key()).toString());
      console.log(`戻せます：${f}（カード${n.cards}・友達${n.friends}・鍵${n.keys}）`);
    } else if (cmd === 'open' && out) {
      fs.writeFileSync(out, unseal(fs.readFileSync(last()), key()), { mode: 0o600 });
      console.log(`書き出しました：${out}（使い終わったら消してください）`);
    } else {
      console.error('使い方：npm run card:backup ／ npm run card:backup:check');
      process.exitCode = 1;
    }
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
