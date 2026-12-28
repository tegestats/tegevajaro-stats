// テゲサポカード：端末の記録とサーバーへの自動保存・顔認証（パスキー）
// 先に端末（localStorage の tg:card）へ書き、あとからサーバーへ送る。電波が悪くても入力は消えない
import { newCard, freshKeys, pubOf, friendKey, reportNo } from '../lib/cardcore.js';

const KEY = 'tg:card';
const blank = () => ({
  card: null,
  draft: newCard(),
  friends: {},
  order: [],
  pubs: {},
  token: '',
  keyed: false,
  dirty: false,
  dirtyF: [],
  exF: [],
  delF: [],
  errs: {},
  chk: {},
  rev: 0,
  at: 0,
  scan: null,
  stopped: false,
});
const load = () => {
  try {
    return { ...blank(), ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {
    return blank();
  }
};
export let S = load();
let onChange = () => {};
export const watch = fn => {
  onChange = fn;
};
const put = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(S));
    return true;
  } catch {
    return false;
  }
};
// カメラで読むと新しいタブで開くので、書く前に必ず読み直す（別のタブの分を消さない）
export function change(fn) {
  S = load();
  fn(S);
  const ok = put();
  return ok;
}
/** 署名の鍵を用意する（まだカードを作っていない人の分も。はじめの1回だけ） */
export async function ready() {
  if (!S.draft.key) {
    const k = await freshKeys();
    change(s => {
      if (!s.draft.key) Object.assign(s.draft, k);
    });
  }
}
const mineOf = c => pubOf(c.key);
export const myPub = () => mineOf(S.card || S.draft);
export const isMine = pub => pub === myPub();
addEventListener('storage', e => {
  if (e.key === KEY || e.key === null) {
    S = load();
    onChange();
  }
});

let API = '';
export const setApi = u => {
  API = u;
};
export async function api(act, body = {}, { get = false } = {}) {
  let r;
  try {
    r = await fetch(API + act, {
      method: get ? 'GET' : 'POST',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      headers: {
        ...(get ? {} : { 'Content-Type': 'application/json' }),
        ...(S.token ? { Authorization: 'Bearer ' + S.token } : {}),
      },
      ...(get ? {} : { body: JSON.stringify(body), keepalive: act === 'sync' && JSON.stringify(body).length < 15000 }),
    });
  } catch {
    throw Object.assign(new Error('つながりませんでした。電波のよいところで、もう一度お試しください'), { code: 'net' });
  }
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.ok)
    throw Object.assign(new Error(d.error || 'うまくいきませんでした。少し待ってから、もう一度お試しください'), {
      code: d.code || '',
    });
  return d;
}

export const setCard = fn => {
  change(s => {
    fn(s.card);
    s.dirty = true;
  });
  push();
};
/** 相手のしるし（fk）・報告番号・もう持っているカード */
export async function friendOf(pub) {
  const fk = await friendKey(myPub(), pub);
  return { fk, rid: await reportNo(pub), before: S.friends[fk] || null };
}
/** who：friendOf の答え。make(いま持っているカード) が登録する中身を返す */
export function setFriend(who, pub, make, checked) {
  const { fk, rid } = who;
  const ok = change(s => {
    s.friends[fk] = make(s.friends[fk] || null);
    s.order = [fk, ...s.order.filter(x => x !== fk)];
    s.pubs[fk] = [pub];
    if (!checked) s.chk[fk] = rid;
    s.dirtyF = [...new Set([...s.dirtyF, fk])];
    s.exF = [...new Set([...s.exF, fk])];
    s.delF = s.delF.filter(x => x !== fk);
  });
  if (!ok) throw new Error('このスマホに保存できませんでした。空き容量を確かめてください');
  push();
  return fk;
}
function forget(s, fk) {
  for (const o of [s.friends, s.pubs, s.errs, s.chk]) delete o[fk];
  for (const k of ['order', 'dirtyF', 'exF']) s[k] = s[k].filter(x => x !== fk);
  s.delF = [...new Set([...s.delF, fk])];
}
export const setMemo = (fk, memo) => {
  change(s => {
    if (s.friends[fk]) {
      s.friends[fk].memo = memo;
      delete s.errs[fk];
      s.dirtyF = [...new Set([...s.dirtyF, fk])];
    }
  });
  push();
};
export const dropFriend = fk => {
  change(s => forget(s, fk));
  push();
};

/** 止めたカードでないか。答えが来ないとき（電波・サーバー）は null：登録を進めて、つながったあとで確かめる */
export async function isStopped(rid) {
  try {
    return (
      (await Promise.race([api('check', { rid }), new Promise((_, no) => setTimeout(() => no(new Error()), 2500))]))
        .stop === true
    );
  } catch {
    return null;
  }
}
async function recheck() {
  for (const [fk, rid] of Object.entries(S.chk).slice(0, 10)) {
    const x = await isStopped(rid);
    if (x === null) return;
    change(s => {
      delete s.chk[fk];
      if (x) {
        forget(s, fk);
        s.news = BLOCKED;
      }
    });
    if (x) onChange();
  }
}
const BLOCKED = '交換したカードのうち1枚は、いま使えないカードだったので、外しました';

// ---- 自動保存 ----
// 続けて変えた分は、少し待って1回にまとめて送る。失敗したら、間隔をのばし・ばらして送り直す（みんなが同時に送り直さないように）
let timer = 0,
  running = null,
  fails = 0;
export let trouble = ''; // まだ保存できていない理由（画面に出す）
const waiting = () => S.dirty || S.dirtyF.length > 0 || S.delF.length > 0;
export const unsaved = () => (S.token && waiting() ? trouble : '');
const later = ms => {
  clearTimeout(timer);
  timer = setTimeout(sync, ms);
};
export function push() {
  if (S.token) later(fails ? backoff(fails) : 2500);
}
export const backoff = (n, dice = Math.random()) => Math.min(30 * 60000, 15000 * 2 ** (n - 1)) * (0.5 + dice);
export function sync() {
  clearTimeout(timer);
  return (running ||= doSync().finally(() => {
    running = null;
  }));
}
async function doSync() {
  if (!S.token) return;
  const tried = new Set();
  trouble = '';
  try {
    for (let i = 0; i < 20; i++) {
      // 1回に40枚まで。残りは続けて送る
      const card = S.dirty && S.card && !tried.has('card') ? S.card : null,
        del = S.delF.slice(0, 40),
        fks = S.dirtyF.filter(k => !tried.has(k)).slice(0, 40);
      if (i && !card && !del.length && !fks.length) break;
      if (card) tried.add('card');
      fks.forEach(k => tried.add(k));
      const sentC = JSON.stringify(card),
        sent = Object.fromEntries(fks.filter(k => S.friends[k]).map(k => [k, JSON.stringify(S.friends[k])]));
      const d = await api('sync', {
        rev: S.rev,
        ...(card ? { card } : {}),
        friends: Object.keys(sent).map(fk => ({ fk, data: S.friends[fk], exchange: S.exF.includes(fk) })),
        del,
      });
      change(s => {
        s.errs = Object.fromEntries(Object.entries(s.errs).filter(([k]) => !tried.has(k)));
        s.delF = s.delF.filter(k => !del.includes(k));
        s.dirtyF = s.dirtyF.filter(k => s.friends[k]);
        if (!d.stopped) {
          if (card && !d.errors.card && JSON.stringify(s.card) === sentC) s.dirty = false;
          for (const k of Object.keys(sent))
            if (!d.errors[k]) {
              s.exF = s.exF.filter(x => x !== k);
              if (JSON.stringify(s.friends[k]) === sent[k]) {
                delete s.pubs[k];
                delete s.chk[k];
                s.dirtyF = s.dirtyF.filter(x => x !== k);
              }
            }
          for (const [k, e] of Object.entries(d.errors))
            if (e.code === 'blocked') {
              forget(s, k);
              s.delF = s.delF.filter(x => x !== k);
              s.news = BLOCKED;
            } else s.errs[k] = e.error;
        }
        take(s, d);
        s.at = Date.now();
      });
      if (d.stopped) break;
    }
    fails = 0;
    trouble = Object.values(S.errs)[0] || '';
    onChange();
  } catch (e) {
    trouble = e.code === 'net' ? '電波がつながったら、自動で送ります' : e.message;
    fails++;
    if (e.code === 'closed') {
      clear();
      await ready();
    } // 別のスマホから「全部閉じる」をされた：この端末の中身を消す
    else if (e.code === 'login')
      change(s => {
        s.token = '';
      });
    else later(backoff(fails));
    onChange();
  }
}
// サーバーの内容を端末に入れる（full は全部、ふだんは変わった分だけ）。まだ送れていない変更は端末のほうを残す
function take(s, d) {
  if (d.data && (!s.dirty || !s.card)) s.card = d.data;
  const keep = k => s.friends[k] && s.dirtyF.includes(k),
    del = new Set(s.delF),
    got = (d.friends || []).filter(f => !del.has(f.fk) && !keep(f.fk));
  if (d.full) {
    s.friends = Object.fromEntries(Object.entries(s.friends).filter(([k]) => keep(k)));
    s.order = s.order.filter(k => s.friends[k]);
  }
  for (const k of d.gone || [])
    if (!keep(k)) {
      delete s.friends[k];
      s.order = s.order.filter(x => x !== k);
    }
  for (const f of got) s.friends[f.fk] = f.data;
  s.order = d.full
    ? [...s.order, ...got.map(f => f.fk)]
    : [...got.filter(f => !s.order.includes(f.fk)).map(f => f.fk), ...s.order];
  s.rev = d.rev;
  s.stopped = !!d.stopped;
}
/** ページを開いたとき。変わったものがなく、さっき確かめたばかりなら、何も送らない */
export async function refresh() {
  if (S.token && (waiting() || Date.now() - S.at > 5 * 60000)) await sync();
  await recheck();
}
addEventListener('online', () => {
  if (S.token || Object.keys(S.chk).length) setTimeout(refresh, 1000 + Math.random() * 20000);
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && S.token && waiting() && !fails) sync();
});

// ---- 顔認証（パスキー） ----
const b64u = b =>
  btoa(String.fromCharCode(...new Uint8Array(b)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
const un = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
export const canPasskey = () => !!(window.PublicKeyCredential && navigator.credentials?.create);
/** Xのアプリ内など、顔認証が使えない・記録が残りにくい画面か */
export const inApp = () =>
  !canPasskey() || /Twitter|Line\/|Instagram|FBAN|FBAV|FB_IAB|MicroMessenger|; wv\)/i.test(navigator.userAgent);
const quit = e =>
  e?.name === 'NotAllowedError' || e?.name === 'AbortError'
    ? Object.assign(new Error('顔認証を途中でやめました。入力した内容は残っています'), { code: 'quit' })
    : e?.code !== undefined && typeof e.code === 'string'
      ? e
      : new Error('この画面では顔認証を使えませんでした。SafariかChromeで開いてください');
async function makeKey(kind) {
  const { challenge } = await api('challenge', { kind });
  const c = await navigator.credentials.create({
    publicKey: {
      challenge: un(challenge),
      rp: { id: location.hostname, name: 'テゲスタ！' },
      user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'テゲサポカード', displayName: 'テゲサポカード' },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 },
      ],
      authenticatorSelection: { residentKey: 'required', requireResidentKey: true, userVerification: 'required' },
      hints: ['client-device'],
      attestation: 'none',
      timeout: 120000,
    },
  });
  return {
    id: c.id,
    type: c.type,
    response: {
      clientDataJSON: b64u(c.response.clientDataJSON),
      attestationObject: b64u(c.response.attestationObject),
    },
  };
}
export async function register(turnstile) {
  try {
    const credential = await makeKey('create'),
      sent = JSON.stringify(S.card);
    const d = await api('create', { data: S.card, turnstile, credential });
    change(s => {
      s.token = d.token;
      s.keyed = true;
      s.stopped = false;
      s.rev = d.rev;
      s.at = 0;
      s.errs = {};
      s.dirty = JSON.stringify(s.card) !== sent;
      s.dirtyF = Object.keys(s.friends);
    });
    sync();
  } catch (e) {
    throw quit(e);
  }
}
export async function addKey() {
  try {
    await api('add', { credential: await makeKey('add') });
  } catch (e) {
    throw quit(e);
  }
}
// 開いたカードを端末に入れる。この端末でまだ保存していない分（カードなしで交換した友達）は一緒にし、別の人のカードの分は混ぜない
async function open(d) {
  const mine = pubOf(d.data.key),
    other = S.keyed && S.card && pubOf(S.card.key) !== mine,
    moved = {};
  // しるしは2人の鍵の組から作るので、戻したカードの鍵で作り直す（同じ人が2枚に増えないように）
  if (!S.keyed) for (const fk of S.dirtyF) if (S.pubs[fk]) moved[fk] = await friendKey(mine, S.pubs[fk][0]);
  change(s => {
    s.errs = {};
    s.at = Date.now();
    if (other) {
      s.dirtyF = [];
      s.exF = [];
      s.pubs = {};
      s.chk = {};
    }
    if (!s.keyed || other) {
      s.dirty = false;
      s.delF = [];
    }
    const re = x => moved[x] || x;
    s.friends = Object.fromEntries(Object.entries(s.friends).map(([k, f]) => [re(k), f]));
    s.chk = Object.fromEntries(Object.entries(s.chk).map(([k, v]) => [re(k), v]));
    s.order = s.order.map(re);
    s.dirtyF = s.dirtyF.map(re);
    s.exF = s.exF.map(re);
    s.pubs = Object.fromEntries(Object.entries(s.pubs).map(([k, v]) => [re(k), v]));
    s.token = d.token;
    s.keyed = true;
    take(s, d);
  });
  sync();
  onChange();
}
export async function login() {
  try {
    const { challenge } = await api('challenge', { kind: 'login' });
    const c = await navigator.credentials.get({
      publicKey: { challenge: un(challenge), rpId: location.hostname, userVerification: 'required', timeout: 120000 },
    });
    await open(
      await api('login', {
        credential: {
          id: c.id,
          type: c.type,
          response: {
            clientDataJSON: b64u(c.response.clientDataJSON),
            authenticatorData: b64u(c.response.authenticatorData),
            signature: b64u(c.response.signature),
          },
        },
      }),
    );
  } catch (e) {
    throw quit(e);
  }
}
export async function useMove(code) {
  await open(await api('move-use', { code }));
}
const clear = () => {
  clearTimeout(timer);
  localStorage.removeItem(KEY);
  S = load();
  trouble = '';
};
export async function wipeAll() {
  if (S.token) await api('delete');
  clear();
  await ready();
}
/** このスマホから閉じる：サーバーのカードは残し、この端末の中身だけを消す */
export async function closeHere() {
  try {
    await api('logout');
  } catch {
    /* つながらなくても、この端末の合言葉は消える */
  }
  clear();
  await ready();
}
export const pending = () => waiting();
export const closeOthers = keys => api('close-others', { keys });

// ---- 別のブラウザへの引き継ぎ（本人が押したときだけ作る。# より後ろなので、サーバーには送られない） ----
// 入れるのは 名前・推し・読み取ったカード だけ。鍵・友達・メモ・行った試合・見せない項目は入れない。鍵は、受け取った側で必ず新しく作る
export function handoffOf(card, scan) {
  const d = {
    n: card.name || '',
    o: card.oshi && card.show?.oshi !== false ? card.oshi : null,
    s: scan ? { p: scan.p, at: scan.at } : null,
  };
  return 'D' + b64u(new TextEncoder().encode(JSON.stringify(d)));
}
export const handoff = () => handoffOf(S.card || S.draft, S.scan);
/** 読むだけ（まだ何も変えない）。読めなければ null */
export function readHandoff(str) {
  try {
    const d = JSON.parse(new TextDecoder().decode(un(str))),
      i = x => Number.isInteger(x) && x >= 0 && x < 1e9;
    return {
      name: typeof d.n === 'string' ? [...d.n].slice(0, 20).join('') : '',
      oshi: d.o && i(d.o.id) && i(d.o.no) ? { id: d.o.id, no: d.o.no } : null,
      scan:
        typeof d.s?.p === 'string' && Number.isFinite(d.s.at)
          ? { p: d.s.p.slice(0, 6000), at: Math.min(d.s.at, Date.now()) }
          : null,
    };
  } catch {
    return null;
  }
}
/** 確認の画面で「続きから使う」を押したあと。もうカードがある端末では、読み取ったカードだけ受け取る */
export const useHandoff = d =>
  change(s => {
    if (d.scan) s.scan = d.scan;
    if (!s.card) {
      s.draft.name = d.name;
      s.draft.oshi = d.oshi;
    }
  });
