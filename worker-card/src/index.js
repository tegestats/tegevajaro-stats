// テゲサポカードの受付（Cloudflare Workers + D1 + Turnstile）。投稿受付（worker/）とは別の Worker・別のデータベース。くわしくは docs/card.md
// - 誰のカードかは、必ずセッション（顔認証のあとに渡す合言葉）から決める。送られてきた番号では決めない
// - セッション・「別のスマホに移す」の合言葉は、ハッシュだけを保存する
// - 回線（IP）ごとの上限は、新しく作るときだけ。ほかはカードごと
// - ページを開くたびに全部は読まない：端末の番号 rev がサーバーと同じなら、1行見るだけで終わる
import { normalizeCard, normalizeFriend, FRIEND_MAX, isReportNo, reportNo, pubOf } from '../../src/lib/cardcore.js';
import { sign, verify } from '../../src/lib/cardsign.js';
import { PLAYERS } from '../../src/lib/cardnames.js';
import { MATCH_DAYS } from '../../src/lib/carddays.js';
import { jstDay, ipHash, sha256 } from '../../worker/src/validate.js';
import { verifyRegister, verifyLogin, challengeOf, b64u } from './webauthn.js';
import { usageAlarm, failAlarm, countAlarm, weekly } from './report.js';

const SESSION_DAYS = 180, CH_SECONDS = 300, BODY = 120000, UNUSED_DAYS = 730, MOVE_MINUTES = 10, BATCH = 40;
// カード1枚が1日に使える量。上限はアカウント全体（投稿・予想・ハートも）で分け合うので、1人で使い切れないようにする
const ROWS_DAILY = 1500, PULL_DAILY = 200, LOGIN_DAILY = 50;   // 保存する行・まとめて受け取る回数・顔認証で開く回数
const REST = 0.7;   // カード全体で1日の上限のこの割合まで使ったら、その日の保存を休む
const te = new TextEncoder();
const today = () => jstDay(new Date(Date.now()));
const rand = n => b64u(crypto.getRandomValues(new Uint8Array(n)));
const iso = (ms = 0) => new Date(Date.now() + ms).toISOString();
class Stop extends Error { constructor(status, error, code = '') { super(error); this.status = status; this.code = code; } }
const WAIT = '混み合っています。少し待ってから、もう一度お試しください', OFF = 'テゲサポカードは、いまお休みしています', FULL = '今日は使う人が多いので、保存をお休みしています。あした、もう一度お試しください';
const HEAD = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'" };
const json = (status, body, origin) => new Response(JSON.stringify(body), { status, headers: { ...HEAD, ...(origin ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {}) } });

async function turnstile(token, env, ip, allowed) {
  if (!token || typeof token !== 'string' || token.length > 2048) return false;
  const form = new FormData(); form.append('secret', env.TURNSTILE_SECRET); form.append('response', token); if (ip) form.append('remoteip', ip);
  const hosts = [...allowed.map(o => new URL(o).hostname), ...(env.TEST_MODE === '1' ? ['example.com'] : [])];   // テスト用キーは example.com を返す
  try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form }), d = await r.json().catch(() => ({}));
    const ok = d.success === true && (!d.action || d.action === 'card') && hosts.includes(d.hostname);
    if (!ok) console.error('turnstile', r.status, (d['error-codes'] || []).join(), d.action || '', d.hostname || '');   // 断った理由だけ（人の情報は入れない）
    return ok;
  } catch { return false; }
}

// スイッチは30秒だけ覚えておく（受付のたびに読まない）。切りかえは30秒以内に効く
const memo = new WeakMap();
async function flagsOf(env) {
  const keep = Number(env.FLAG_SECONDS ?? 30) * 1000, m = memo.get(env.DB);
  if (m && Date.now() - m.at < keep) return m.v;
  const [f, d] = await env.DB.batch([env.DB.prepare("SELECT k, v FROM card_flags WHERE k IN ('enabled', 'create')"), env.DB.prepare("SELECT k, n FROM card_daily WHERE day = ? AND k IN ('req', 'rr', 'rw')").bind(today())]);
  const v = Object.fromEntries(f.results.map(x => [x.k, x.v])), lim = { req: env.LIMIT_REQ, rr: env.LIMIT_READ, rw: env.LIMIT_WRITE };
  v.rest = d.results.some(x => Number(lim[x.k]) > 0 && x.n >= Number(lim[x.k]) * REST);
  memo.set(env.DB, { at: Date.now(), v }); return v;
}

// ---- 使い捨てのチャレンジ：サーバーの鍵で署名して渡し（保存しない）、使われたら印を残して2回目を断る ----
const mac = async (env, s) => {
  const k = await crypto.subtle.importKey('raw', te.encode('card-challenge|' + env.IP_HASH_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64u(await crypto.subtle.sign('HMAC', k, te.encode(s)));
};
async function newChallenge(env, kind, who = '') {
  const body = `${rand(16)}.${Math.floor(Date.now() / 1000) + CH_SECONDS}`;
  return b64u(te.encode(`${body}.${await mac(env, `${kind}|${who}|${body}`)}`));
}
async function useChallenge(env, ch, kind, who = '') {
  let s = ''; try { s = atob(ch.replace(/-/g, '+').replace(/_/g, '/')); } catch { /* 下で断る */ }
  const [r, exp, sig] = s.split('.');
  if (!r || !sig || !/^\d+$/.test(exp) || Number(exp) * 1000 < Date.now() || sig !== await mac(env, `${kind}|${who}|${r}.${exp}`)) throw new Stop(403, '確認の時間が切れました。もう一度お試しください');
  const u = await env.DB.prepare('INSERT OR IGNORE INTO card_used (hash, expires_at) VALUES (?, ?)').bind(await sha256(ch), Number(exp)).run();
  if (!u.meta.changes) throw new Stop(403, '確認の時間が切れました。もう一度お試しください');
}

// ---- 回数 ----
const bump = (env, day, hash, max) => env.DB.prepare('INSERT INTO card_counts (day, hash, n) VALUES (?, ?, 1) ON CONFLICT(day, hash) DO UPDATE SET n = n + 1 WHERE n < ? RETURNING n').bind(day, hash, max).first();
async function perCard(env, id, kind, max) {
  const day = today();
  if (!await bump(env, day, await sha256(`card|${kind}|${id}|${day}`), max)) throw new Stop(429, WAIT, 'wait');
}
async function createKeys(env, ip) {
  const day = today(), slot = Math.floor(Date.now() / 600000), game = MATCH_DAYS.includes(day);
  const lim = (k, d, g) => Math.max(1, Number(game ? env[k + '_GAME'] ?? env[k] : env[k]) || (game ? g : d));
  return { day, list: [
    [await ipHash(ip + '|card', env.IP_HASH_SECRET, day), lim('CARD_CREATE_DAILY', 300, 1500)],
    [await ipHash(`${ip}|card10|${slot}`, env.IP_HASH_SECRET, day), lim('CARD_CREATE_10MIN', 60, 300)]] };
}

// ---- セッション ----
async function newSession(env, card, key = '') {
  const token = rand(32);
  await env.DB.prepare('INSERT INTO card_sessions (hash, card_id, key_id, expires_at) VALUES (?, ?, ?, ?)').bind(await sha256(token), card, key, iso(SESSION_DAYS * 86400e3)).run();
  return token;
}
async function who(env, request) {
  const t = (request.headers.get('Authorization') || '').match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1];
  const row = t && await env.DB.prepare('SELECT c.id, c.status, c.used_day, c.rev, c.card_rev, c.fn, c.sync_n, s.hash, s.key_id, s.expires_at AS exp FROM card_sessions s JOIN cards c ON c.id = s.card_id WHERE s.hash = ? AND s.expires_at > ?').bind(await sha256(t), iso()).first();
  if (!row) throw new Stop(401, 'もう一度、顔認証で開いてください', 'login');
  if (row.exp[0] === 'x') throw new Stop(401, 'ほかのスマホから閉じられました', 'closed');
  return row;
}
const live = c => { if (c.status !== 'ok') throw new Stop(403, 'このカードは、いま使えません。「テゲスタ！への連絡」からご連絡ください', 'stopped'); };
const parse = j => { try { return JSON.parse(j); } catch { return null; } };
/** 全部の中身（顔認証で開いたとき・別のスマホに移したときだけ） */
async function everything(env, id) {
  const [c, f] = await env.DB.batch([env.DB.prepare('SELECT data, status, rev FROM cards WHERE id = ?').bind(id), env.DB.prepare('SELECT fk, data FROM card_friends WHERE card_id = ? AND gone = 0 ORDER BY rev DESC').bind(id)]);
  const x = c.results[0]; return { data: parse(x.data), stopped: x.status !== 'ok', rev: x.rev, full: true, friends: f.results.map(r => ({ fk: r.fk, data: parse(r.data) })) };
}
const cardData = (raw, prev = null) => { const r = normalizeCard(raw, PLAYERS, prev); if (!r.ok) throw new Stop(400, r.error, 'bad'); return r.value; };
// 送られてきた公開鍵が本当にその人のものか（秘密の鍵と組になっているか）。ほかの人の報告番号を名乗らせない
const pair = async k => { try { const m = new Uint8Array(16); return await verify(pubOf(k), m, await sign(k, m)); } catch { return false; } };
/** 日ごとの数だけ（名前やカードの番号は入れない）：created・deleted・meet・fail・limit */
const count = (env, k, n = 1) => env.DB.prepare('INSERT INTO card_daily (day, k, n) VALUES (?1, ?2, ?3) ON CONFLICT(day, k) DO UPDATE SET n = n + ?3').bind(today(), k, n);
const blocked = (env, rid) => env.DB.prepare("SELECT 1 AS x FROM cards WHERE rid = ?1 AND status != 'ok' LIMIT 1").bind(rid).first();
const wipe = (env, id) => ['card_friends', 'card_keys', 'card_sessions', 'card_moves'].map(t => env.DB.prepare(`DELETE FROM ${t} WHERE card_id = ?`).bind(id)).concat(env.DB.prepare('DELETE FROM cards WHERE id = ?').bind(id));
const total = (env, n) => env.DB.prepare("UPDATE card_flags SET v = CAST(MAX(0, CAST(v AS INTEGER) + ?) AS TEXT) WHERE k = 'n' RETURNING v").bind(n);
const FK = /^[0-9a-f]{32}$/;

/**
 * 保存と受け取りを1回で：{ rev, card?, friends?: [{ fk, data, exchange }], del?: [fk] }
 * 1件が断られても、ほかは保存する（errors に理由）。ほかのスマホで変わった分だけを返す
 */
async function syncCard(env, me, q) {
  const day = today(), errors = {}, had0 = Number.isInteger(q.rev) ? q.rev : 0, first = me.used_day !== day;
  const put = (Array.isArray(q.friends) ? q.friends : []).filter(f => f && FK.test(f.fk)).slice(0, BATCH), del = (Array.isArray(q.del) ? q.del : []).filter(x => FK.test(x)).slice(0, BATCH);
  const busy = !!(q.card || put.length || del.length), stopped = me.status !== 'ok', cost = 1 + put.length + del.length;
  if (busy && !first && me.sync_n + cost > ROWS_DAILY) throw new Stop(429, WAIT, 'wait');
  if (had0 !== me.rev) await perCard(env, me.id, 'pull', PULL_DAILY);   // 番号がちがうときは、友達の行を全部見るので、回数を数える
  const work = [], seen = new Set(); let card = null, fn = 0, meet = 0;
  if (q.card && !stopped) {
    const prev = parse((await env.DB.prepare('SELECT data FROM cards WHERE id = ?').bind(me.id).first()).data);
    try { card = cardData(prev ? { ...q.card, key: prev.key } : q.card, prev); } catch (e) { if (!(e instanceof Stop)) throw e; errors.card = { error: e.message, code: e.code }; }   // 鍵は、作ったときから変えられない
  }
  const all = [...new Set([...put.map(f => f.fk), ...del])], olds = new Map();
  if (all.length) for (const r of (await env.DB.prepare(`SELECT fk, data, gone FROM card_friends WHERE card_id = ? AND fk IN (${all.map(() => '?').join(',')})`).bind(me.id, ...all).all()).results) olds.set(r.fk, r);
  const alive = fk => olds.get(fk) && !olds.get(fk).gone;
  const REV = '(SELECT rev FROM cards WHERE id = ?1)';
  for (const fk of del) if (alive(fk)) { seen.add(fk); fn--; work.push(env.DB.prepare(`UPDATE card_friends SET data = '', gone = 1, day = ?3, rev = ${REV} WHERE card_id = ?1 AND fk = ?2`).bind(me.id, fk, day)); }
  if (!stopped) {
    const fresh = put.map(f => f.data?.rid).filter(isReportNo), bad = new Set();
    if (fresh.length) for (const r of (await env.DB.prepare(`SELECT rid FROM cards WHERE rid IN (${fresh.map(() => '?').join(',')}) AND status != 'ok'`).bind(...fresh).all()).results) bad.add(r.rid);
    for (const f of put) {
      if (seen.has(f.fk)) continue; seen.add(f.fk);
      const old = alive(f.fk) ? parse(olds.get(f.fk).data) || {} : null, r = normalizeFriend(f.data, PLAYERS, old);
      const no = (code, error) => { errors[f.fk] = { code, error }; };
      if (!r.ok) { no('bad', r.error); continue; }
      if (!old && r.value.rid && bad.has(r.value.rid)) { no('blocked', 'このカードは、いま登録できません'); continue; }
      if (!old && me.fn + fn >= FRIEND_MAX) { no('full', `交換したカードは${FRIEND_MAX}枚までです`); continue; }
      if (!old) fn++;
      if (f.exchange === true) meet++;
      work.push(env.DB.prepare(`INSERT INTO card_friends (card_id, fk, data, rev, gone, day) VALUES (?1, ?2, ?3, ${REV}, 0, ?4) ON CONFLICT(card_id, fk) DO UPDATE SET data = excluded.data, rev = excluded.rev, gone = 0, day = excluded.day`).bind(me.id, f.fk, JSON.stringify(r.value), day));
    }
  }
  let rev = me.rev;
  if (card || work.length) {
    const res = await env.DB.batch([
      env.DB.prepare(`UPDATE cards SET rev = rev + 1, fn = MAX(0, fn + ?2), used_day = ?3, sync_n = CASE WHEN used_day = ?3 THEN sync_n + ?4 ELSE ?4 END${card ? ', data = ?5, card_rev = rev + 1' : ''} WHERE id = ?1 RETURNING rev`).bind(me.id, fn, day, cost, ...(card ? [JSON.stringify(card)] : [])),
      ...work, ...(meet ? [count(env, 'meet', meet)] : [])]);
    rev = res[0].results[0].rev;
  } else if (first || busy) await env.DB.prepare('UPDATE cards SET sync_n = CASE WHEN used_day = ?2 THEN sync_n + ?3 ELSE ?3 END, used_day = ?2 WHERE id = ?1').bind(me.id, day, busy ? cost : 0).run();   // 断られた分も数える
  const nErr = Object.values(errors).filter(e => e.code === 'bad').length; if (nErr) await count(env, 'fail', nErr).run();
  const out = { rev, stopped, errors, failed: nErr };
  if (had0 === me.rev) return { ...out, same: true };   // ほかのスマホでは変わっていない
  if (!had0 || had0 > me.rev) return { ...out, ...await everything(env, me.id), stopped };
  const [c, f] = await env.DB.batch([env.DB.prepare('SELECT data, rev FROM cards WHERE id = ? AND card_rev > ?').bind(me.id, had0), env.DB.prepare('SELECT fk, data, gone FROM card_friends WHERE card_id = ? AND rev > ?').bind(me.id, had0)]);
  const rows = f.results.filter(r => !seen.has(r.fk));
  return { ...out, ...(c.results.length && !card ? { data: parse(c.results[0].data) } : {}), friends: rows.filter(r => !r.gone).map(r => ({ fk: r.fk, data: parse(r.data) })), gone: rows.filter(r => r.gone).map(r => r.fk) };
}

// 使った行数を足しながら D1 を呼ぶ（1日の上限の見積もり用）
function meter(db) {
  const use = { rr: 0, rw: 0 }, add = r => { use.rr += r?.meta?.rows_read || 0; use.rw += r?.meta?.rows_written || 0; return r; };
  const wrap = st => ({ st, bind: (...a) => wrap(st.bind(...a)), all: async () => add(await st.all()), run: async () => add(await st.run()), first: async () => (add(await st.all())).results?.[0] ?? null });
  return { use, prepare: q => wrap(db.prepare(q)), batch: async l => (await db.batch(l.map(x => x.st))).map(add) };
}

export async function card(request, env0, ctx) {
  const allowed = String(env0.ALLOWED_ORIGIN || '').split(',').map(x => x.trim()).filter(Boolean), origin = request.headers.get('Origin') || '', okOrigin = allowed.includes(origin) ? origin : '';
  const url = new URL(request.url);
  if (env0.CARD_ENABLED !== '1' || !url.pathname.startsWith('/api/card/')) return json(404, { ok: false, error: 'not found' });
  if (request.method === 'OPTIONS') {
    if (!okOrigin) return new Response(null, { status: 403 });
    return new Response(null, { status: 204, headers: { 'Access-Control-Allow-Origin': okOrigin, 'Access-Control-Allow-Methods': 'GET, POST',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Max-Age': '86400', Vary: 'Origin' } });
  }
  if (!okOrigin) return json(403, { ok: false, error: '送信できませんでした' });
  const db = meter(env0.DB), env = { ...env0, DB: db }, act = url.pathname.slice('/api/card/'.length);
  const rp = { origin: okOrigin, rpId: new URL(okOrigin).hostname }, done = body => json(200, { ok: true, ...body }, okOrigin);
  let failed = 0;
  try {
    const flags = await flagsOf(env0), on = flags.enabled !== '0', make = flags.create !== '0';
    if (act === 'status' && request.method === 'GET') return done({ on, create: make });
    if (request.method !== 'POST') throw new Stop(405, '送信できませんでした');
    if (!(request.headers.get('Content-Type') || '').startsWith('application/json')) throw new Stop(415, '送信できませんでした');
    // 止めているあいだも、顔認証で開いて、閉じる・消すことはできる
    if (!on && !['login', 'delete', 'logout', 'challenge'].includes(act)) throw new Stop(503, OFF, 'off');
    // 使いすぎの日は、保存だけを休む（投稿・予想・ハートの分を残す）。開く・閉じる・消すことはでき、QRと交換はスマホの中だけで動く
    if (flags.rest && !['login', 'delete', 'logout', 'close-others', 'challenge'].includes(act)) throw new Stop(503, FULL, 'rest');
    const text = await request.text();
    if (text.length > BODY) throw new Stop(413, '内容が長すぎます');
    const q = parse(text);
    if (!q || typeof q !== 'object') throw new Stop(400, '送信内容を読み取れませんでした');
    const ip = request.headers.get('CF-Connecting-IP') || '';

    if (act === 'challenge') {
      if (!on && q.kind !== 'login') throw new Stop(503, OFF, 'off');
      if (flags.rest && q.kind !== 'login') throw new Stop(503, FULL, 'rest');
      if (q.kind === 'create') {
        if (!make) throw new Stop(503, '新しくカードを作る受付は、いまお休みしています。入力した内容は残っています', 'createoff');   // 先に上限を見る（顔認証をしたあとで断らないように）
        const { day, list } = await createKeys(env, ip);
        for (const [h, max] of list) if (((await env.DB.prepare('SELECT n FROM card_counts WHERE day = ? AND hash = ?').bind(day, h).first())?.n || 0) >= max) throw new Stop(429, WAIT, 'wait');
        return done({ challenge: await newChallenge(env, 'create') });
      }
      if (q.kind === 'login') return done({ challenge: await newChallenge(env, 'login') });
      if (q.kind === 'add') { const c = await who(env, request); live(c); return done({ challenge: await newChallenge(env, 'add', c.id) }); }
      throw new Stop(400, '送信できませんでした');
    }
    if (act === 'create') {
      if (!make) throw new Stop(503, '新しくカードを作る受付は、いまお休みしています。入力した内容は残っています', 'createoff');
      const c0 = cardData(q.data), data = JSON.stringify(c0);
      if (!await pair(c0.key)) throw new Stop(400, 'カードの形を読み取れませんでした', 'bad');
      if (!await turnstile(q.turnstile, env, ip, allowed)) throw new Stop(403, '確認に失敗しました。少し待ってから、もう一度お試しください', 'wait');
      const ch = challengeOf(q.credential); await useChallenge(env, ch, 'create');
      const key = await verifyRegister(q.credential, { ...rp, challenge: ch });
      if (!key) throw new Stop(403, '顔認証を確かめられませんでした。もう一度お試しください');
      const { day, list } = await createKeys(env, ip);
      for (const [h, max] of list) if (!await bump(env, day, h, max)) throw new Stop(429, WAIT, 'wait');
      const id = rand(16);
      let n = 0;
      try {
        const res = await env.DB.batch([
          env.DB.prepare("INSERT INTO cards (id, data, status, rid, created_day, used_day) VALUES (?, ?, 'ok', ?, ?, ?)").bind(id, data, await reportNo(pubOf(c0.key)), day, day),
          env.DB.prepare('INSERT INTO card_keys (id, card_id, rp_id, alg, jwk, count) VALUES (?, ?, ?, ?, ?, ?)').bind(key.id, id, rp.rpId, key.alg, JSON.stringify(key.jwk), key.count),
          count(env, 'created'), total(env, 1),
        ]); n = Number(res.at(-1).results[0]?.v || 0);
      } catch { throw new Stop(409, '顔認証を確かめられませんでした。もう一度お試しください'); }   // 同じ鍵の番号は2度使えない
      await countAlarm(env, ctx, n);
      return done({ token: await newSession(env, id, key.id), rev: 1 });
    }
    if (act === 'login') {
      const ch = challengeOf(q.credential);   // 本人だと確かめるまでは、何も書かない
      if (!ch) throw new Stop(403, '顔認証を確かめられませんでした。もう一度お試しください');
      const k = await env.DB.prepare('SELECT * FROM card_keys WHERE id = ? AND rp_id = ?').bind(String(q.credential?.id || ''), rp.rpId).first();
      if (!k) throw new Stop(404, 'この鍵のカードは見つかりませんでした。消したか、まだ作っていないカードです', 'none');
      const r = await verifyLogin(q.credential, { alg: k.alg, jwk: JSON.parse(k.jwk), count: k.count }, { ...rp, challenge: ch });
      if (!r) throw new Stop(403, '顔認証を確かめられませんでした。もう一度お試しください');
      await useChallenge(env, ch, 'login'); await perCard(env, k.card_id, 'login', LOGIN_DAILY);
      await env.DB.batch([
        env.DB.prepare('UPDATE card_keys SET count = ? WHERE id = ?').bind(r.count, k.id),
        env.DB.prepare('UPDATE cards SET used_day = ? WHERE id = ?').bind(today(), k.card_id)]);
      return done({ token: await newSession(env, k.card_id, k.id), ...await everything(env, k.card_id) });
    }
    // 別のスマホに移す：move-new（前のスマホがQRを出す）→ move-use（新しいスマホが読む。まだ開けない）→ move-see・move-ok（前のスマホで番号を見くらべて許可）→ move-get（新しいスマホで開く）
    if (act === 'move-use' || act === 'move-get') {
      const code = typeof q.code === 'string' && /^[A-Za-z0-9_-]{43}$/.test(q.code) ? await sha256(q.code) : '', GONE = () => new Stop(404, 'このQRはもう使えません。前のスマホで作り直してください', 'none');
      if (!code) throw GONE();
      if (act === 'move-use') {   // 読めるのは1回だけ。合言葉を、待っている間だけのものに入れかえる
        const wait = rand(32), pin = String(crypto.getRandomValues(new Uint32Array(1))[0] % 10000).padStart(4, '0');
        if (!await env.DB.prepare("UPDATE card_moves SET hash = ?, pin = ? WHERE hash = ? AND expires_at > ? AND pin = '' RETURNING card_id").bind(await sha256(wait), pin, code, iso()).first()) throw GONE();
        return done({ wait, pin });
      }
      const m = await env.DB.prepare("SELECT ok FROM card_moves WHERE hash = ? AND expires_at > ? AND pin != ''").bind(code, iso()).first();
      if (!m) throw GONE();
      if (!m.ok) return done({ waiting: true });
      const c = await env.DB.prepare('DELETE FROM card_moves WHERE hash = ? AND ok = 1 RETURNING card_id').bind(code).first(); if (!c) throw GONE();
      return done({ token: await newSession(env, c.card_id), ...await everything(env, c.card_id) });
    }

    if (act === 'check') {   // 登録する前に、運営が止めたカードでないかを確かめる（答えは「登録できるか」だけ）
      const c = isReportNo(q.rid) && await blocked(env, q.rid); return done({ stop: !!c });
    }

    // ---- ここから下は、開いている本人だけ ----
    const me = await who(env, request);
    if (act === 'sync') { const r = await syncCard(env, me, q); failed = r.failed; delete r.failed; return done(r); }
    if (act === 'delete') { await env.DB.batch([...wipe(env, me.id), count(env, 'deleted'), total(env, -1)]); return done({}); }
    if (act === 'logout') { await env.DB.prepare('DELETE FROM card_sessions WHERE hash = ?').bind(me.hash).run(); return done({}); }
    if (act === 'close-others') {   // ほかのスマホを全部閉じる。keys なら、いま使っている顔認証のほかも外す
      if (q.keys === true && !(me.key_id && await env.DB.prepare('SELECT 1 AS x FROM card_keys WHERE id = ? AND card_id = ?').bind(me.key_id, me.id).first())) throw new Stop(409, '先に、このスマホの顔認証を足してください', 'nokey');
      await env.DB.batch([
        env.DB.prepare("UPDATE card_sessions SET expires_at = 'x' || expires_at WHERE card_id = ? AND hash != ? AND expires_at NOT LIKE 'x%'").bind(me.id, me.hash), env.DB.prepare('DELETE FROM card_moves WHERE card_id = ?').bind(me.id),
        ...(q.keys === true ? [env.DB.prepare('DELETE FROM card_keys WHERE card_id = ? AND id != ?').bind(me.id, me.key_id)] : [])]);
      return done({});
    }
    live(me);
    if (act === 'add') {
      const ch = challengeOf(q.credential);
      const key = await verifyRegister(q.credential, { ...rp, challenge: ch });
      if (!key) throw new Stop(403, '顔認証を確かめられませんでした。もう一度お試しください');
      await useChallenge(env, ch, 'add', me.id); await perCard(env, me.id, 'add', 30);
      const w = await env.DB.prepare('INSERT OR IGNORE INTO card_keys (id, card_id, rp_id, alg, jwk, count) SELECT ?1, ?2, ?3, ?4, ?5, ?6 WHERE (SELECT COUNT(*) FROM card_keys WHERE card_id = ?2) < 10')
        .bind(key.id, me.id, rp.rpId, key.alg, JSON.stringify(key.jwk), key.count).run();
      if (!w.meta.changes) throw new Stop(409, 'これ以上、顔認証を足せません');
      await env.DB.prepare('UPDATE card_sessions SET key_id = ? WHERE hash = ?').bind(key.id, me.hash).run();
      return done({});
    }
    if (act === 'move-new') {   // カードごとに1つ・10分で切れる。作り直すと、前のものは使えなくなる
      await perCard(env, me.id, 'move', 50);
      const code = rand(32);
      await env.DB.prepare('INSERT INTO card_moves (card_id, hash, expires_at) VALUES (?, ?, ?) ON CONFLICT(card_id) DO UPDATE SET hash = excluded.hash, expires_at = excluded.expires_at, pin = \'\', ok = 0').bind(me.id, await sha256(code), iso(MOVE_MINUTES * 60000)).run();
      return done({ code, minutes: MOVE_MINUTES });
    }
    if (act === 'move-see') {   // 新しいスマホが読んだら、その画面と同じ番号を返す
      const m = await env.DB.prepare('SELECT pin FROM card_moves WHERE card_id = ? AND expires_at > ?').bind(me.id, iso()).first();
      return done({ pin: m?.pin || '', gone: !m });
    }
    if (act === 'move-ok') {   // 見た番号と同じときだけ許可する。「ちがう」なら、その場で使えなくする
      const pin = String(q.pin || ''); if (!/^\d{4}$/.test(pin)) throw new Stop(400, '送信できませんでした');
      const r = await env.DB.prepare(q.ok === true ? 'UPDATE card_moves SET ok = 1 WHERE card_id = ? AND pin = ? AND expires_at > ?' : 'DELETE FROM card_moves WHERE card_id = ? AND pin = ? AND expires_at > ?').bind(me.id, pin, iso()).run();
      if (!r.meta.changes) throw new Stop(404, 'このQRはもう使えません。もう一度作り直してください', 'none');
      return done({});
    }
    throw new Stop(404, 'not found');
  } catch (e) {
    const st = e instanceof Stop ? e.status : 500;
    try { if (st === 429) await count(env, 'limit').run(); else if (st === 500 && ['sync', 'create'].includes(act)) { await count(env, 'fail').run(); failed = 1; } } catch { /* 数えられなくても、答えは返す */ }
    if (e instanceof Stop) return json(e.status, { ok: false, error: e.message, code: e.code }, okOrigin);
    console.error('card', act, e?.message);
    return json(500, { ok: false, error: 'うまくいきませんでした。少し待ってから、もう一度お試しください', code: 'wait' }, okOrigin);
  } finally {
    if (env0.CARD_MEASURE === '1') console.log(`use ${act} ${db.use.rr} ${db.use.rw}`);   // 手元で行数を測るときだけ（tools/card_load.mjs）
    const later = (async () => { try { if (failed) await failAlarm(env0, ctx); await usageAlarm(env0, ctx, db.use); } catch { /* 知らせは、できるときだけ */ } })();
    if (ctx?.waitUntil) ctx.waitUntil(later); else await later;
  }
}

/** 毎日の片付け。月曜は、2年使われていないカード・半年前に消した友達の行も片付け、数のまとめを Discord に送る */
export async function daily(env, ctx) {
  if (env.CARD_ENABLED !== '1') return;
  await env.DB.batch([
    env.DB.prepare('DELETE FROM card_used WHERE expires_at < ?').bind(Math.floor(Date.now() / 1000)),
    env.DB.prepare("DELETE FROM card_sessions WHERE LTRIM(expires_at, 'x') < ?").bind(iso()), env.DB.prepare('DELETE FROM card_moves WHERE expires_at < ?').bind(iso()),
    env.DB.prepare('DELETE FROM card_counts WHERE day < ?').bind(jstDay(new Date(Date.now() - 86400e3)))]);
  if (new Date(Date.now() + 9 * 3600e3).getUTCDay() !== 1) return;
  const old = jstDay(new Date(Date.now() - UNUSED_DAYS * 86400e3)), IN = '(SELECT id FROM cards WHERE used_day < ?)';
  const res = await env.DB.batch([
    ...['card_friends', 'card_keys', 'card_sessions', 'card_moves'].map(t => env.DB.prepare(`DELETE FROM ${t} WHERE card_id IN ${IN}`).bind(old)),
    env.DB.prepare('DELETE FROM card_friends WHERE gone = 1 AND day < ?').bind(jstDay(new Date(Date.now() - (SESSION_DAYS + 5) * 86400e3))),
    env.DB.prepare('DELETE FROM cards WHERE used_day < ?').bind(old)]);
  const gone = res.at(-1).meta.changes; if (gone) await env.DB.batch([count(env, 'deleted', gone), total(env, -gone)]);
  await weekly(env, ctx, MATCH_DAYS);
}
export default { fetch: card, scheduled: (_e, env, ctx) => daily(env, ctx) };
