// テゲサポカードのサーバー：顔認証（パスキー）の確認・他人のカードに触れないこと・回数・止めるスイッチ
import { makePen } from '../../src/lib/cardpen.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import worker from '../src/index.js';
import { fakeDevice } from '../../tools/fake_passkey.mjs';
import { MATCH_DAYS } from '../../src/lib/carddays.js';
import { usageAlarm, countAlarm } from '../src/report.js';
import { FRIEND_MAX, newCard, freshKeys, pubOf, reportNo, makeFriend, publicView, normalizeCard } from '../../src/lib/cardcore.js';

const ORIGIN = 'https://test-tegesta.pages.dev', RP = 'test-tegesta.pages.dev';
const device = () => fakeDevice(ORIGIN, RP);

// D1 のかわり（同じ SQLite）
function d1() {
  const db = new DatabaseSync(':memory:');
  db.exec(fs.readFileSync('worker-card/schema.sql', 'utf8'));
  const stmt = (sql, a = []) => ({
    bind: (...x) => stmt(sql, x),
    first: async () => db.prepare(sql).get(...a) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...a) }),
    both: async () => (/^\s*SELECT|RETURNING/i.test(sql) ? { results: db.prepare(sql).all(...a), meta: { changes: 1 } } : { results: [], meta: { changes: Number(db.prepare(sql).run(...a).changes) } }),
    run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...a).changes) } }),
  });
  let line = Promise.resolve();   // 本物の D1 と同じく、まとめての処理は1つずつ順番に
  const inOrder = fn => (line = line.then(fn, fn));
  return { raw: db, prepare: sql => stmt(sql), batch: l => inOrder(async () => { db.exec('BEGIN'); try { const r = []; for (const s of l) r.push(await s.both()); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } }) };
}
const envOf = o => ({ DB: d1(), ALLOWED_ORIGIN: ORIGIN, IP_HASH_SECRET: 's', TURNSTILE_SECRET: 't', TEST_MODE: '1', CARD_ENABLED: '1', FLAG_SECONDS: '0', ...o });
globalThis.fetch = async () => new Response(JSON.stringify({ success: true, hostname: 'example.com' }));   // Turnstile

const raw = async (env, act, body = {}, { token, origin = ORIGIN, ip = '203.0.113.5', method = 'POST' } = {}) => {
  const r = await worker.fetch(new Request('https://api.example/api/card/' + act, { method, headers: { Origin: origin, 'Content-Type': 'application/json', 'CF-Connecting-IP': ip, ...(token ? { Authorization: 'Bearer ' + token } : {}) }, ...(method === 'POST' ? { body: JSON.stringify(body) } : {}) }), env, {});
  return { status: r.status, ...(await r.json().catch(() => ({}))) };
};

// 端末がする形に直して送る：保存も受け取りも sync の1つ。save・friend・friend-delete・me は、テストで読みやすくするための呼び名
const call = async (env, act, b = {}, o = {}) => {
  const q = { save: { rev: 1, card: b.data, card_id: b.card_id, x: b.x }, friend: { rev: 1, friends: [{ fk: b.fk, data: b.data, exchange: b.exchange }], card_id: b.card_id }, 'friend-delete': { rev: 1, del: [b.fk], card_id: b.card_id }, me: { rev: 0 } }[act];
  if (!q) return raw(env, act, b, o);
  const r = await raw(env, 'sync', q, o), e = r.errors && Object.values(r.errors)[0];
  return e ? { ...r, status: 400, code: e.code } : r.stopped && act !== 'me' ? { ...r, code: 'stopped' } : r;
};

const POOL = await Promise.all(Array.from({ length: 12 }, freshKeys)); let seq = 0;   // カードごとに別の鍵
const cardOf = name => ({ ...newCard(POOL[seq++ % 12]), name });
const ch = async (env, kind, o) => (await call(env, 'challenge', { kind }, o)).challenge;
async function join(env, name, o) {
  const dev = await device(), data = cardOf(name);
  const r = await call(env, 'create', { data, turnstile: 'x', credential: await dev.create(await ch(env, 'create', o)) }, o);
  return { dev, data, ...r };
}
const friendOf = (name, memo = '') => makeFriend(publicView(normalizeCard(cardOf(name)).value), null, [], Date.now(), { before: memo ? { memo } : null });
const FK = 'ab'.repeat(16);
/** 別のスマホに移す：読む → 番号を見くらべて許可 → 開く */
const move = async (env, token) => {
  const u = await raw(env, 'move-use', { code: (await raw(env, 'move-new', {}, { token })).code });
  assert.equal((await raw(env, 'move-ok', { pin: (await raw(env, 'move-see', {}, { token })).pin, ok: true }, { token })).status, 200);
  return raw(env, 'move-get', { code: u.wait });
};

test('作る → 顔認証で開く → 同じ内容が戻る。合言葉はハッシュだけ保存', async () => {
  const env = envOf(), a = await join(env, 'テゲ太');
  assert.equal(a.status, 200);
  await call(env, 'friend', { fk: FK, data: friendOf('ともだち', 'メモ'), exchange: true }, { token: a.token });
  const r = await call(env, 'login', { credential: await a.dev.get(await ch(env, 'login')) });
  assert.equal(r.data.name, 'テゲ太'); assert.deepEqual(r.data.key, a.data.key); assert.equal(r.friends[0].data.memo, 'メモ'); assert.notEqual(r.token, a.token);
  const dump = JSON.stringify(['cards', 'card_keys', 'card_sessions', 'card_used', 'card_friends', 'card_counts'].map(t => env.DB.raw.prepare(`SELECT * FROM ${t}`).all()));
  assert.ok(!dump.includes(a.token) && !dump.includes(r.token) && !dump.includes('203.0.113.5'));
});
test('顔認証の確認：ちがうドメイン・使い回し・別の用途・にせの署名・本人確認なしを断る', async () => {
  const env = envOf(), a = await join(env, 'テゲ太'), other = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const bad = async (o, kind = 'login') => (await call(env, 'login', { credential: await a.dev.get(await ch(env, kind), o) })).status;
  assert.equal(await bad({ origin: 'https://evil.example' }), 403);
  assert.equal(await bad({ rp: 'evil.example' }), 403);
  assert.equal(await bad({ flags: 1 }), 403);
  assert.equal(await bad({ key: other }), 403);
  assert.equal(await bad({}, 'create'), 403);
  const once = await a.dev.get(await ch(env, 'login'));
  assert.equal((await call(env, 'login', { credential: once })).status, 200);
  assert.equal((await call(env, 'login', { credential: once })).status, 403);
  assert.equal((await call(env, 'login', { credential: await a.dev.get('AAAA') })).status, 403);
  for (const o of [{ origin: 'https://evil.example' }, { rp: 'evil.example' }, { flags: 0x41 }, { type: 'webauthn.get' }]) {
    const d = await device();
    assert.equal((await call(env, 'create', { data: cardOf('テゲ'), turnstile: 'x', credential: await d.create(await ch(env, 'create'), o) })).status, 403);
  }
  assert.equal((await call(env, 'login', { credential: null })).status, 403);
  assert.equal((await call(env, 'status', {}, { origin: 'https://evil.example', method: 'GET' })).status, 403);
});
test('数え番号が戻った鍵は断る', async () => {
  const env = envOf(), a = await join(env, 'テゲ太');
  const go = async n => (await call(env, 'login', { credential: await a.dev.get(await ch(env, 'login'), { n }) })).status;
  assert.equal(await go(5), 200); assert.equal(await go(5), 403); assert.equal(await go(6), 200);
});
test('チャレンジは5分で切れる', async () => {
  const env = envOf(), a = await join(env, 'テゲ太'), c = await ch(env, 'login'), now = Date.now;
  Date.now = () => now() + 301e3;
  try { assert.equal((await call(env, 'login', { credential: await a.dev.get(c) })).status, 403); } finally { Date.now = now; }
});
test('同じ回線の2台：カード・友達・メモが混ざらず、相手のものを読む・書く・消すことができない', async () => {
  const env = envOf(), a = await join(env, 'テゲ太'), b = await join(env, 'テゲ子');
  await Promise.all([
    call(env, 'friend', { fk: FK, data: friendOf('えーの友', 'えーのメモ'), exchange: true }, { token: a.token }),
    call(env, 'friend', { fk: FK, data: friendOf('びーの友', 'びーのメモ'), exchange: true }, { token: b.token }),
    call(env, 'save', { data: { ...a.data, bio: 'えー' } }, { token: a.token }), call(env, 'save', { data: { ...b.data, bio: 'びー' } }, { token: b.token })]);
  const A = await call(env, 'me', {}, { token: a.token }), B = await call(env, 'me', {}, { token: b.token });
  assert.deepEqual([A.data.name, A.data.bio, A.friends.length, A.friends[0].data.name, A.friends[0].data.memo], ['テゲ太', 'えー', 1, 'えーの友', 'えーのメモ']);
  assert.deepEqual([B.data.name, B.data.bio, B.friends.length, B.friends[0].data.name, B.friends[0].data.memo], ['テゲ子', 'びー', 1, 'びーの友', 'びーのメモ']);
  // ほかの人の番号を混ぜて送っても、自分の分にしか効かない
  const bId = env.DB.raw.prepare("SELECT id FROM cards WHERE data LIKE '%テゲ子%'").get().id;
  await call(env, 'save', { id: bId, card_id: bId, data: { ...a.data, bio: 'かえた' } }, { token: a.token });
  await call(env, 'friend-delete', { card_id: bId, fk: FK }, { token: a.token });
  await call(env, 'delete', { id: bId, card_id: bId }, { token: a.token });
  assert.deepEqual(await call(env, 'me', {}, { token: b.token }), B);
  assert.equal((await call(env, 'me', {}, { token: a.token })).status, 401);
  for (const act of ['me', 'save', 'friend', 'friend-delete', 'delete', 'move-new', 'move-see', 'move-ok', 'add', 'logout']) for (const token of [undefined, 'x', 'A'.repeat(43)]) assert.equal((await call(env, act, { data: a.data, fk: FK }, { token })).status, 401, act);
  assert.equal(env.DB.raw.prepare('SELECT COUNT(*) AS n FROM card_friends').get().n, 1);
});
test('別のカードの「顔認証を足す」チャレンジは使えない', async () => {
  const env = envOf(), a = await join(env, 'テゲ太'), b = await join(env, 'テゲ子'), d = await device();
  const c = await ch(env, 'add', { token: b.token });
  assert.equal((await call(env, 'add', { credential: await d.create(c) }, { token: a.token })).status, 403);
  assert.equal((await call(env, 'add', { credential: await d.create(await ch(env, 'add', { token: a.token })) }, { token: a.token })).status, 200);
  assert.equal((await call(env, 'login', { credential: await d.get(await ch(env, 'login')) })).data.name, 'テゲ太');
});
test('作る上限：10分60件・1日300件は設定で変わり、保存や開くは止まらない', async () => {
  const env = envOf({ CARD_CREATE_10MIN: '2' }), a = await join(env, 'a子'); await join(env, 'b子');
  const c = await call(env, 'challenge', { kind: 'create' });
  assert.equal(c.status, 429); assert.equal(c.code, 'wait'); assert.match(c.error, /少し待ってから、もう一度/);
  assert.equal((await call(env, 'save', { data: a.data }, { token: a.token })).status, 200);
  assert.equal((await call(env, 'login', { credential: await a.dev.get(await ch(env, 'login')) })).status, 200);
  assert.equal((await join(env, 'c子', { ip: '203.0.113.9' })).status, 200);
  const now = Date.now; Date.now = () => now() + 600e3;
  try { assert.equal((await call(env, 'challenge', { kind: 'create' })).status, 200); } finally { Date.now = now; }
  const day = envOf({ CARD_CREATE_DAILY: '1' }); await join(day, 'a子');
  assert.equal((await call(day, 'challenge', { kind: 'create' })).status, 429);
});
const daily = env => Object.fromEntries(env.DB.raw.prepare("SELECT k, n FROM card_daily WHERE k NOT IN ('req', 'rr', 'rw')").all().map(x => [x.k, x.n]));
test('友達は上限の枚数まで（交換しなおしは入る）。数は日ごとの数だけ', async () => {
  const env = envOf(), a = await join(env, 'テゲ太'), id = env.DB.raw.prepare('SELECT id FROM cards').get().id;
  for (let i = 0; i < FRIEND_MAX - 1; i++) env.DB.raw.prepare('INSERT INTO card_friends VALUES (?, ?, ?, 1, 0, ?)').run(id, String(i), '{}', ''); env.DB.raw.exec(`UPDATE cards SET fn = ${FRIEND_MAX - 1}`);
  const put = (fk, exchange = true) => call(env, 'friend', { fk, data: friendOf('友'), exchange }, { token: a.token });
  assert.equal((await put(FK)).status, 200); assert.equal((await put('cd'.repeat(16))).code, 'full'); assert.equal((await put(FK)).status, 200);
  await put(FK, false);
  assert.deepEqual(daily(env), { created: 1, meet: 2 });
});
test('別のスマホに移す：作り直すと古いものは使えず、使えるのは1回だけ', async () => {
  const env = envOf(), a = await join(env, 'テゲ太');
  const one = (await call(env, 'move-new', {}, { token: a.token })).code, two = (await call(env, 'move-new', {}, { token: a.token })).code;
  assert.equal((await call(env, 'move-use', { code: one })).status, 404);
  const u = await call(env, 'move-use', { code: two }), see = async () => call(env, 'move-see', {}, { token: a.token }), get = () => call(env, 'move-get', { code: u.wait });
  assert.match(u.pin, /^\d{4}$/); assert.ok(!('token' in u) && !('data' in u)); assert.equal((await see()).pin, u.pin);
  // 許可するまで開けない。番号がちがう・ほかの人の許可では進まない
  assert.equal((await get()).waiting, true); const b = await join(env, 'テゲ子');
  assert.equal((await call(env, 'move-ok', { pin: String((Number(u.pin) + 1) % 10000).padStart(4, '0'), ok: true }, { token: a.token })).status, 404);
  assert.equal((await call(env, 'move-ok', { pin: u.pin, ok: true }, { token: b.token })).status, 404); assert.equal((await get()).waiting, true);
  assert.equal((await call(env, 'move-use', { code: u.wait })).status, 404); assert.equal((await call(env, 'move-get', { code: two })).status, 404);
  assert.equal((await call(env, 'move-ok', { pin: u.pin, ok: true }, { token: a.token })).status, 200);
  const g = await get(); assert.equal(g.data.name, 'テゲ太'); assert.ok(g.token); assert.equal((await get()).status, 404); assert.equal((await see()).gone, true);
  assert.equal((await call(env, 'move-use', { code: two })).status, 404);
  const no = await call(env, 'move-use', { code: (await call(env, 'move-new', {}, { token: a.token })).code });   // 「ちがう」を押すと、開けないまま終わる
  assert.equal((await call(env, 'move-ok', { pin: no.pin, ok: false }, { token: a.token })).status, 200); assert.equal((await call(env, 'move-get', { code: no.wait })).status, 404);
  const three = await call(env, 'move-new', {}, { token: a.token }), now = Date.now; assert.equal(three.minutes, 10);
  Date.now = () => now() + 601e3; try { assert.equal((await call(env, 'move-use', { code: three.code })).status, 404); } finally { Date.now = now; }
});
test('中身の点検はサーバーでも：長すぎ・URL・HTML は文字のまま', async () => {
  const env = envOf(), a = await join(env, 'テゲ太'), s = d => call(env, 'save', { data: { ...a.data, ...d } }, { token: a.token });
  assert.equal((await s({ name: 'あ'.repeat(13) })).status, 400); assert.equal((await s({ bio: 'www.example.com' })).status, 400);
  assert.equal((await s({ name: '<i>a</i>' })).status, 200);
  assert.equal((await call(env, 'save', { data: a.data, x: 'a'.repeat(130000) }, { token: a.token })).status, 413);
});
test('運営がカードを止める・機能を止める・本番では動かない・全部消す・2年', async () => {
  const env = envOf(), a = await join(env, 'テゲ太'), b = await join(env, 'テゲ子'), sql = s => env.DB.raw.exec(s);
  sql("UPDATE cards SET status = 'stopped' WHERE data LIKE '%テゲ太%'");
  assert.equal((await call(env, 'me', {}, { token: a.token })).stopped, true);
  assert.equal((await call(env, 'save', { data: a.data }, { token: a.token })).code, 'stopped');
  sql("UPDATE card_flags SET v = '0' WHERE k = 'enabled'");
  assert.equal((await call(env, 'me', {}, { token: b.token })).code, 'off'); assert.equal((await call(env, 'status', {}, { method: 'GET' })).on, false);
  // お休みの間も、顔認証で開いて消せる（作る・保存・交換はできない）
  const re = await call(env, 'login', { credential: await a.dev.get(await ch(env, 'login')) }); assert.equal(re.status, 200);
  assert.equal((await call(env, 'challenge', { kind: 'create' })).code, 'off'); assert.equal((await call(env, 'save', { data: b.data }, { token: b.token })).code, 'off');
  assert.equal((await call(env, 'delete', {}, { token: re.token })).status, 200);
  sql("UPDATE card_flags SET v = '1' WHERE k = 'enabled'; UPDATE cards SET used_day = '2024-01-01'");
  const now = Date.now; Date.now = () => Date.parse('2027-01-04T04:10:00Z'); try { await worker.scheduled({}, env); } finally { Date.now = now; }   // 月曜
  for (const t of ['cards', 'card_keys', 'card_sessions', 'card_friends', 'card_moves']) assert.equal(env.DB.raw.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n, 0, t);
  assert.equal((await call(envOf({ CARD_ENABLED: undefined }), 'status', {}, { method: 'GET' })).status, 404);
});
test('本番の設定には、まだカードを入れていない', () => {
  assert.ok(!fs.readFileSync('worker-card/wrangler.toml', 'utf8').split('[env.test]')[0].includes('CARD_ENABLED'));
});
test('やめた SNS用QR の分は、前の画面から送られても登録しない。鍵も保存しない', async () => {
  const env = envOf(), a = await join(env, 'テゲ太');
  assert.equal((await call(env, 'friend', { fk: FK, data: { ...friendOf('SNSの人'), via: 'sns' }, exchange: true }, { token: a.token })).code, 'bad');
  assert.equal((await call(env, 'save', { data: { ...a.data, sk: POOL[11].key, ln: 'ab'.repeat(16), link: true, sns: { bio: true } } }, { token: a.token })).status, 200);
  const d = (await call(env, 'me', {}, { token: a.token })).data; for (const k of ['sk', 'ln', 'link', 'sns']) assert.ok(!(k in d), k);
});
test('X・Instagram のアカウントを保存できる。おかしな名前は断る', async () => {
  const env = envOf(), a = await join(env, 'テゲ太'), save = acc => call(env, 'save', { data: { ...a.data, acc } }, { token: a.token });
  assert.equal((await save({ x: 'Tege_Test', ig: 'tege.test' })).status, 200);
  assert.deepEqual((await call(env, 'me', {}, { token: a.token })).data.acc, { x: 'Tege_Test', ig: 'tege.test' });
  assert.notEqual((await save({ x: 'intent/post' })).status, 200);
  assert.equal((await save({ web: 'https://note.com/tege' })).status, 200); assert.deepEqual((await call(env, 'me', {}, { token: a.token })).data.acc, { web: 'https://note.com/tege' });
  assert.equal((await save({ web: 'javascript:alert(1)' })).status, 400); assert.equal((await save({ web: 'https://bit.ly/abc' })).status, 400);
  const pen = sign => call(env, 'save', { data: { ...a.data, sign } }, { token: a.token }), ok = makePen([[[0, 0], [50, 30], [100, 5]]]);
  assert.equal((await pen(ok)).status, 200); assert.equal((await call(env, 'me', {}, { token: a.token })).data.sign, ok); assert.notEqual((await pen('<svg>')).status, 200);
});
test('保存ずみの名前は、あとから使えない言葉になっても断らない。新しい名前は点検する。鍵は変えられない', async () => {
  const env = envOf(), a = await join(env, 'テゲ太'), sql = s => env.DB.raw.exec(s);
  sql("UPDATE cards SET data = json_set(data, '$.name', '橋本啓吾')");   // 作ったあとで、同じ名前の選手が入った
  assert.equal((await call(env, 'save', { data: { ...a.data, name: '橋本啓吾', bio: 'かえた' } }, { token: a.token })).status, 200);
  assert.equal((await call(env, 'save', { data: { ...a.data, name: '松本雄真' } }, { token: a.token })).code, 'bad');
  await call(env, 'save', { data: { ...a.data, ...POOL[11] } }, { token: a.token });
  assert.deepEqual((await call(env, 'me', {}, { token: a.token })).data.key, a.data.key);
  await call(env, 'friend', { fk: FK, data: friendOf('友') }, { token: a.token }); sql("UPDATE card_friends SET data = json_set(data, '$.name', '運営')");
  assert.equal((await call(env, 'friend', { fk: FK, data: { ...friendOf('友'), name: '運営', memo: 'メモ' } }, { token: a.token })).status, 200);
});
test('報告番号：止めたカードは新しく登録できない。番号から名前などは見えない。ほかの人の公開鍵は名乗れない', async () => {
  const env = envOf(), a = await join(env, 'テゲ太'), b = await join(env, 'テゲ子');
  const rid = await reportNo(pubOf(b.data.key));
  assert.deepEqual(await call(env, 'check', { rid }), { status: 200, ok: true, stop: false });
  env.DB.raw.prepare("UPDATE cards SET status = 'stopped' WHERE rid = ?").run(rid);
  for (const r of [rid]) {
    assert.deepEqual(await call(env, 'check', { rid: r }), { status: 200, ok: true, stop: true });
    assert.equal((await call(env, 'friend', { fk: FK, data: { ...friendOf('友'), rid: r } }, { token: a.token })).code, 'blocked');
  }
  assert.deepEqual(await call(env, 'check', { rid: 'AAAAA-AAAAA' }), { status: 200, ok: true, stop: false });
  const d = await device(), fake = { ...cardOf('にせ'), key: { ...b.data.key, d: a.data.key.d } };
  assert.equal((await call(env, 'create', { data: fake, turnstile: 'x', credential: await d.create(await ch(env, 'create')) })).status, 400);
});
test('ほかのスマホを全部閉じる：いまの画面だけ残る。ほかの顔認証も外せる', async () => {
  const env = envOf(), a = await join(env, 'テゲ太'), d2 = await device(), s2 = await move(env, a.token);
  assert.equal((await call(env, 'close-others', { keys: true }, { token: s2.token })).code, 'nokey');   // 自分が開けなくなることは止める
  await call(env, 'add', { credential: await d2.create(await ch(env, 'add', { token: s2.token })) }, { token: s2.token });
  await call(env, 'close-others', {}, { token: s2.token });
  { const c = await call(env, 'me', {}, { token: a.token }); assert.equal(c.status, 401); assert.equal(c.code, 'closed'); } assert.equal((await call(env, 'login', { credential: await a.dev.get(await ch(env, 'login')) })).status, 200);
  assert.equal((await call(env, 'close-others', { keys: true }, { token: s2.token })).status, 200);
  assert.equal((await call(env, 'login', { credential: await a.dev.get(await ch(env, 'login')) })).code, 'none');
  assert.equal((await call(env, 'login', { credential: await d2.get(await ch(env, 'login')) })).status, 200);
  await call(env, 'logout', {}, { token: s2.token }); assert.equal((await call(env, 'me', {}, { token: s2.token })).status, 401);
});
test('利用状況：日ごとの数だけ。失敗が急に増えた日に1回・月曜にまとめを Discord へ（名前や番号は入らない）', async () => {
  const env = envOf({ DISCORD_WEBHOOK: 'https://discord.example/x' }), a = await join(env, 'テゲ太'), sent = [], f = globalThis.fetch, now = Date.now;
  globalThis.fetch = async (u, i) => { if (String(u).startsWith('https://discord')) sent.push(JSON.parse(i.body).content); return f(u, i); };
  try {
    const bad = () => worker.fetch(new Request('https://api.example/api/card/sync', { method: 'POST', headers: { Origin: ORIGIN, 'Content-Type': 'application/json', Authorization: 'Bearer ' + a.token }, body: JSON.stringify({ rev: 1, card: { ...a.data, name: '運営' } }) }), env, { waitUntil: () => {} });
    for (let i = 0; i < 25; i++) await bad();
    assert.equal(sent.length, 1); assert.match(sent[0], /保存の失敗/); assert.equal(daily(env).fail, 25);
    const monday = Date.parse('2027-01-04T04:10:00Z');
    Date.now = () => monday; await worker.scheduled({}, env, { waitUntil: () => {} }); Date.now = () => monday + 86400e3; await worker.scheduled({}, env, { waitUntil: () => {} });
    assert.equal(sent.length, 2); assert.match(sent[1], /いまのカード 1枚/); assert.ok(!sent.join().includes('テゲ太'));
  } finally { globalThis.fetch = f; Date.now = now; }
});
test('投稿受付とは別の Worker・別のデータベース。投稿受付はカードを1つも読みこまない', () => {
  for (const f of fs.readdirSync('worker/src')) assert.ok(!/worker-card|card\.js|cardcore/.test(fs.readFileSync('worker/src/' + f, 'utf8')), f);
  const a = fs.readFileSync('worker/wrangler.toml', 'utf8'), b = fs.readFileSync('worker-card/wrangler.toml', 'utf8'), ids = t => [...t.matchAll(/^(?:name|database_name|database_id) *= *"([^"]+)"/gm)].map(x => x[1]);
  assert.deepEqual(ids(b).filter(x => ids(a).includes(x)), []);
});
test('変わった分だけ受け取る：同じ番号なら何も返さない。ほかのスマホの追加・メモ・消したことが届く', async () => {
  const env = envOf(), a = await join(env, 'テゲ太'), s2 = await move(env, a.token), FK2 = 'cd'.repeat(16);
  const one = (q, t) => raw(env, 'sync', q, { token: t });
  assert.equal((await one({ rev: s2.rev }, s2.token)).same, true);
  const w = await one({ rev: a.rev, card: { ...a.data, bio: 'かえた' }, friends: [{ fk: FK, data: friendOf('一'), exchange: true }, { fk: FK2, data: friendOf('二'), exchange: true }] }, a.token);
  assert.equal(w.same, true); assert.equal(w.rev, 2);   // まとめて送っても、番号は1つ進むだけ
  const d = await one({ rev: s2.rev }, s2.token); assert.deepEqual([d.data.bio, d.friends.length, d.gone.length, d.full], ['かえた', 2, 0, undefined]);
  await one({ rev: 2, del: [FK] }, a.token); const e = await one({ rev: d.rev }, s2.token); assert.deepEqual([e.data, e.friends, e.gone], [undefined, [], [FK]]);
  assert.deepEqual((await one({ rev: 0 }, s2.token)).friends.map(f => f.data.name), ['二']);
  assert.ok(!JSON.stringify(env.DB.raw.prepare('SELECT * FROM card_friends WHERE gone = 1').all()).includes('一'));
});
test('1件が断られても、残りの友達は保存する', async () => {
  const env = envOf(), a = await join(env, 'テゲ太'), r = await raw(env, 'sync', { rev: 1, friends: [{ fk: '1'.repeat(32), data: friendOf('友') }, { fk: '2'.repeat(32), data: { name: '運営' } }, { fk: '3'.repeat(32), data: friendOf('友') }] }, { token: a.token });
  assert.deepEqual(Object.keys(r.errors), ['2'.repeat(32)]); assert.equal(env.DB.raw.prepare('SELECT COUNT(*) AS n FROM card_friends').get().n, 2); assert.equal(env.DB.raw.prepare('SELECT fn FROM cards').get().fn, 2);
});
test('新しく作る受付だけを止めても、今あるカードはふつうに使える', async () => {
  const env = envOf(), a = await join(env, 'テゲ太'); env.DB.raw.exec("UPDATE card_flags SET v = '0' WHERE k = 'create'");
  assert.equal((await call(env, 'challenge', { kind: 'create' })).code, 'createoff'); assert.equal((await call(env, 'status', {}, { method: 'GET' })).create, false);
  assert.equal((await call(env, 'save', { data: { ...a.data, bio: 'ok' } }, { token: a.token })).status, 200); assert.equal((await call(env, 'login', { credential: await a.dev.get(await ch(env, 'login')) })).status, 200);
});
test('同じ回線の上限は、試合の日だけ引き上がる', async () => {
  const env = envOf({ CARD_CREATE_10MIN: '1', CARD_CREATE_10MIN_GAME: '3' }), now = Date.now, at = d => { Date.now = () => Date.parse(d + 'T03:00:00Z'); }, day = MATCH_DAYS.at(-1), off = new Date(Date.parse(day) + 86400e3).toISOString().slice(0, 10);
  try { at(day); for (let i = 0; i < 3; i++) { const j = await join(env, 'テゲ'); assert.equal(j.status, 200, j.error); } assert.equal((await call(env, 'challenge', { kind: 'create' })).status, 429);
    at(off); await join(env, 'テゲ'); assert.equal((await call(env, 'challenge', { kind: 'create' })).status, 429); } finally { Date.now = now; }
});
test('Discord：上限の50%・80%と、300・1,000・3,000枚で1回ずつ', async () => {
  const sent = [], f = globalThis.fetch, ctx = { waitUntil: () => {} }; globalThis.fetch = async (u, i) => { sent.push(JSON.parse(i.body).content.split('\n')[0]); return new Response(''); };
  try {
    const env = envOf({ DISCORD_WEBHOOK: 'x', LIMIT_REQ: '1000', LIMIT_READ: '1e12', LIMIT_WRITE: '1e12' });
    for (let i = 0; i < 50; i++) await usageAlarm(env, ctx, { rr: 1, rw: 1 }, 0);
    assert.equal(sent.length, 2); assert.match(sent[0], /50%/); assert.match(sent[1], /80%/); assert.equal(env.DB.raw.prepare("SELECT n FROM card_daily WHERE k = 'req'").get().n, 1000);
    await usageAlarm(env, ctx, { rr: 1, rw: 1 }, 0.9); assert.equal(env.DB.raw.prepare("SELECT n FROM card_daily WHERE k = 'req'").get().n, 1000);
    for (const n of [299, 300, 300, 1000, 3000]) await countAlarm(env, ctx, n); assert.equal(sent.length, 5);
  } finally { globalThis.fetch = f; }
});
test('カード1枚で1日の上限を使い切れない：保存は行の数・受け取りと顔認証は回数で止まる。次の日は戻る', async () => {
  const env = envOf(), a = await join(env, 'テゲ太'), o = { token: a.token }, now = Date.now, friends = Array.from({ length: 40 }, (_, i) => ({ fk: String(i).padStart(32, '0'), data: friendOf('友') }));
  const until = async (q, max) => { for (let i = 0; i < max; i++) if ((await raw(env, 'sync', q, o)).status === 429) return i; return max; };
  assert.equal(await until({ rev: 1, friends }, 60), 36);   // 41行 × 36回 = 1,476行
  assert.equal((await raw(env, 'sync', { rev: env.DB.raw.prepare('SELECT rev FROM cards').get().rev }, o)).same, true);   // 開くだけなら止まらない
  env.DB.raw.exec('UPDATE cards SET sync_n = 0'); const bad = friends.map(f => ({ ...f, data: { name: '運営' } })); assert.equal(await until({ rev: 1, friends: bad }, 60), 36);   // 断られる中身でも数える
  env.DB.raw.exec("UPDATE cards SET sync_n = 0; DELETE FROM card_counts"); assert.equal(await until({ rev: 0 }, 260), 200);
  for (let i = 0; i < 50; i++) assert.equal((await call(env, 'login', { credential: await a.dev.get(await ch(env, 'login')) })).status, 200);
  assert.equal((await call(env, 'login', { credential: await a.dev.get(await ch(env, 'login')) })).status, 429);
  Date.now = () => now() + 86400e3; try { assert.equal((await raw(env, 'sync', { rev: 0, friends }, o)).status, 200); } finally { Date.now = now; }
});
test('本人だと確かめられない顔認証では、何も書かない', async () => {
  const env = envOf(), a = await join(env, 'テゲ太'), other = await device(), n = () => env.DB.raw.prepare('SELECT (SELECT COUNT(*) FROM card_used) + (SELECT COUNT(*) FROM card_counts) AS n').get().n, before = n();
  assert.equal((await call(env, 'login', { credential: await other.get(await ch(env, 'login')) })).code, 'none'); assert.equal((await call(env, 'login', { credential: await a.dev.get(await ch(env, 'login'), { flags: 1 }) })).status, 403);
  assert.equal(n(), before);
});
test('カード全体で1日の上限の70%まで使った日は、保存だけを休む。開く・消すはできて、次の日は戻る', async () => {
  const env = envOf({ LIMIT_REQ: '100000', LIMIT_READ: '5000000', LIMIT_WRITE: '100000' }), a = await join(env, 'テゲ太'), save = () => call(env, 'save', { data: a.data }, { token: a.token }), now = Date.now;
  const rw = n => env.DB.raw.prepare("INSERT INTO card_daily VALUES (?, 'rw', ?) ON CONFLICT(day, k) DO UPDATE SET n = excluded.n").run(new Date(now() + 9 * 3600e3).toISOString().slice(0, 10), n);
  rw(60000); assert.equal((await save()).status, 200); rw(70000); const r = await save(); assert.equal(r.status, 503); assert.equal(r.code, 'rest');
  assert.equal((await call(env, 'challenge', { kind: 'create' })).code, 'rest'); assert.equal((await call(env, 'status', {}, { method: 'GET' })).on, true);
  Date.now = () => now() + 86400e3; try { assert.equal((await save()).status, 200); } finally { Date.now = now; }
  const l = await call(env, 'login', { credential: await a.dev.get(await ch(env, 'login')) }); assert.equal(l.status, 200); assert.equal((await call(env, 'delete', {}, { token: l.token })).status, 200);
});
