// テゲサポカードの速さと行数を、手元のデータベースだけで測る（1万枚・友達20人ずつ＋友達500人の人）。本番・テスト用サイトにはつながない
//   node tools/card_load.mjs 作業フォルダ
import { spawn, execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fakeDevice } from './fake_passkey.mjs';
import { newCard, freshKeys, normalizeCard, makeFriend, publicView, pubOf, reportNo } from '../src/lib/cardcore.js';

const dir = path.resolve(process.argv[2] || '.card-load'),
  PORT = 8798,
  ORIGIN = 'http://localhost:4321',
  W = ['--yes', 'wrangler@4.150.0'];
fs.mkdirSync(dir, { recursive: true });
const args = ['--env', 'test', '--persist-to', dir],
  CARDS = 10000,
  SAMPLE = 400;
const card = normalizeCard({
  ...newCard(await freshKeys()),
  name: 'テゲ太',
  bio: '声出し担当です！',
  style: 1,
  first: 1584,
  m: Array.from({ length: 60 }, (_, i) => 1500 + i * 3),
  ms: [],
}).value;
const friend = makeFriend(publicView({ ...card, show: { ...card.show } }), null, [], Date.now(), {
    rid: await reportNo(pubOf(card.key)),
  }),
  q = s => `'${s.replace(/'/g, "''")}'`;
const tok = i =>
    crypto
      .createHash('sha256')
      .update('load' + i)
      .digest('base64url'),
  hash = t => crypto.createHash('sha256').update(t).digest('hex');
const N = (n, from = 0) =>
  `WITH RECURSIVE c(i) AS (SELECT ${from} UNION ALL SELECT i + 1 FROM c WHERE i < ${from + n - 1})`;
const day = '2020-01-01';
fs.writeFileSync(
  path.join(dir, 'fill.sql'),
  [
    fs.readFileSync('worker-card/schema.sql', 'utf8'),
    `${N(CARDS)} INSERT OR REPLACE INTO cards (id, data, rid, rev, fn, created_day, used_day) SELECT 'c' || i, ${q(JSON.stringify(card))}, 'r' || i, 5, CASE i WHEN 0 THEN 500 ELSE 20 END, '${day}', date('now', '+9 hours') FROM c;`,
    ...Array.from(
      { length: 20 },
      (_, k) =>
        `${N(CARDS)} INSERT OR REPLACE INTO card_friends (card_id, fk, data, rev, day) SELECT 'c' || i, printf('%032x', ${k + 1}), ${q(JSON.stringify(friend))}, 5, '${day}' FROM c;`,
    ),
    `${N(500)} INSERT OR REPLACE INTO card_friends (card_id, fk, data, rev, day) SELECT 'c0', printf('%032x', i + 1), ${q(JSON.stringify(friend))}, 5, '${day}' FROM c;`,
    ...Array.from(
      { length: SAMPLE },
      (_, i) =>
        `INSERT OR REPLACE INTO card_sessions (hash, card_id, expires_at) VALUES ('${hash(tok(i))}', 'c${i}', '2099-01-01');`,
    ),
  ].join('\n'),
);
const t0 = Date.now();
execFileSync(
  'npx',
  [...W, 'd1', 'execute', 'test-tegesta-card-db', ...args, '--local', '--file', path.join(dir, 'fill.sql')],
  { cwd: 'worker-card', stdio: ['ignore', 'ignore', 'inherit'] },
);
console.log(`用意 ${((Date.now() - t0) / 1000).toFixed(1)}秒（カード${CARDS}枚・友達${CARDS * 20 + 480}枚）`);
const srv = spawn(
  'npx',
  [
    ...W,
    'dev',
    ...args,
    '--port',
    String(PORT),
    '--var',
    'CARD_MEASURE:1',
    '--var',
    'IP_HASH_SECRET:x',
    '--var',
    'TURNSTILE_SECRET:1x0000000000000000000000000000000AA',
    '--var',
    'CARD_CREATE_10MIN:9999',
    '--var',
    'CARD_CREATE_DAILY:9999',
    '--var',
    'FLAG_SECONDS:30',
  ],
  { cwd: 'worker-card', stdio: ['ignore', 'pipe', 'pipe'], detached: true },
);
let log = '';
srv.stdout.on('data', d => {
  log += d;
});
srv.stderr.on('data', d => {
  log += d;
});
const call = async (i, body) => {
  const t = performance.now(),
    r = await fetch(`http://localhost:${PORT}/api/card/sync`, {
      method: 'POST',
      headers: { Origin: ORIGIN, 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok(i) },
      body: JSON.stringify(body),
    }),
    x = await r.text();
  if (!r.ok) throw new Error(x);
  return { ms: performance.now() - t, bytes: x.length, d: JSON.parse(x) };
};
try {
  for (let i = 0; i < 100; i++) {
    try {
      await fetch(`http://localhost:${PORT}/`);
      break;
    } catch {
      await new Promise(r => setTimeout(r, 200));
    }
  }
  await call(1, { rev: 5 });
  const run = async (name, n, conc, fn) => {
    await new Promise(r => setTimeout(r, 300));
    log = '';
    const ms = [];
    let k = 0,
      bytes = 0;
    const t = performance.now();
    await Promise.all(
      Array.from({ length: conc }, async () => {
        while (k < n) {
          const r = await fn(k++);
          ms.push(r.ms);
          bytes = Math.max(bytes, r.bytes);
        }
      }),
    );
    const all = (performance.now() - t) / 1000;
    await new Promise(r => setTimeout(r, 500));
    ms.sort((a, b) => a - b);
    const u = [...log.matchAll(/use sync (\d+) (\d+)/g)].map(m => [+m[1], +m[2]]),
      avg = j => (u.length ? (u.reduce((a, x) => a + x[j], 0) / u.length).toFixed(1) : '?');
    console.log(
      `${name}：まんなか${ms[ms.length >> 1].toFixed(0)}ms・遅いほう${ms[Math.floor(ms.length * 0.95)].toFixed(0)}ms・1秒に${(n / all).toFixed(0)}回／読み${avg(0)}行・書き${avg(1)}行・返事${(bytes / 1000).toFixed(1)}KB（${u.length}回分）`,
    );
  };
  const S = SAMPLE - 1;
  await run('開く（変わりなし）', 390, 20, i => call(1 + (i % S), { rev: 5 }));
  await run('開く（全部・友達20人）', 200, 20, i => call(1 + (i % S), { rev: 0 }));
  await run('開く（全部・友達500人）', 20, 2, () => call(0, { rev: 0 }));
  await run('カードを保存', 390, 20, i => call(1 + (i % S), { rev: 5, card: { ...card, bio: 'かえた' + i } }));
  await run('友達を1人登録', 390, 20, i =>
    call(1 + (i % S), {
      rev: 6,
      friends: [{ fk: crypto.randomBytes(16).toString('hex'), data: friend, exchange: true }],
    }),
  );
  await run('友達500人の人がメモを直す', 20, 1, i =>
    call(0, { rev: 5 + i, friends: [{ fk: '1'.padStart(32, '0'), data: { ...friend, memo: 'm' + i } }] }),
  );
  // 新しく作る：顔認証はにせの端末。1人分の行数
  log = '';
  const post = async (act, b) => {
    const r = await fetch(`http://localhost:${PORT}/api/card/${act}`, {
        method: 'POST',
        headers: { Origin: ORIGIN, 'Content-Type': 'application/json' },
        body: JSON.stringify(b),
      }),
      d = await r.json();
    if (!r.ok) throw new Error(act + ' ' + d.error);
    return d;
  };
  for (let i = 0; i < 5; i++) {
    const dev = await fakeDevice(ORIGIN, 'localhost'),
      data = { ...newCard(await freshKeys()), name: 'テゲ' };
    await post('create', {
      data,
      turnstile: 'x',
      credential: await dev.create((await post('challenge', { kind: 'create' })).challenge),
    });
    await post('login', { credential: await dev.get((await post('challenge', { kind: 'login' })).challenge) });
  }
  await new Promise(r => setTimeout(r, 500));
  for (const [act, n] of [
    ['challenge', '合言葉をもらう'],
    ['create', '新しく作る'],
    ['login', '顔認証で開く'],
  ]) {
    const u = [...log.matchAll(new RegExp(`use ${act} (\\d+) (\\d+)`, 'g'))];
    console.log(
      `${n}：読み${(u.reduce((a, m) => a + +m[1], 0) / u.length).toFixed(1)}行・書き${(u.reduce((a, m) => a + +m[2], 0) / u.length).toFixed(1)}行（${u.length}回分）`,
    );
  }
} catch (e) {
  console.error(e.message, log.slice(-800));
} finally {
  try {
    process.kill(-srv.pid);
  } catch {
    /* もう止まっている */
  }
}
