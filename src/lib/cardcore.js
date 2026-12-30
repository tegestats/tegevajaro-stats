// テゲサポカードの計算（ブラウザ・Worker・テストで共用。fs などは使わない）
//
// ・試合の番号＝試合の日付（2021-01-01 を 1 とした通し日数）。試合が増えても、節が変わっても、シーズンが変わってもずれない
// ・カードの形には版の番号 v を入れる。形を変えるときは CARD_V を上げて migrate に直し方を足す（古い形も読めるように。tests/card.test.js）
// ・QR に入れるのは publicView で、見せる項目だけ。見せない項目は「未入力」とまったく同じ中身になる
// ・QR には電子署名を付ける（cardsign.js）。同じ人かどうかは、署名を確かめた公開鍵（pub）だけで決める
import { makeKeys, goodKeys, pubOf, pubBytes, sign, verify } from './cardsign.js';
import { readPen, slimPen, penBytes, bytesPen } from './cardpen.js';
import { checkName, checkBio, checkStyle, checkSns, SNS_KEYS, checkWeb, cleanMemo, cleanText } from './cardtext.js';

export { makeKeys, pubOf } from './cardsign.js';
export const CARD_V = 1, QR_V = 1;
export const QR_MINUTES = 2, FRIEND_MAX = 1200;   // カードの光の最後（1000人。src/card/glow.js）に届いたあとも、続けて交換できる数
export const SHOW = ['oshi', 'style', 'bio', 'acc', 'sign'];   // acc：X・Instagram のアカウントと、Webサイト1つ { x, ig, web }（x・ig は @ なし、web は https の URL。ないものは入れない）。sign：手書きのサイン（cardpen.js の文字）
const shown = (c, k) => c.show?.[k] !== false;

const DAY = 86400e3, EPOCH = Date.UTC(2020, 11, 31);
export const dayOf = date => Math.round((Date.parse(date + 'T00:00:00Z') - EPOCH) / DAY);
export const dateOf = day => new Date(EPOCH + day * DAY).toISOString().slice(0, 10);
/** 日本時間の今日の番号 */
export const todayNo = (now = Date.now()) => dayOf(new Date(now + 9 * 3600e3).toISOString().slice(0, 10));

const int = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
const DAY_MAX = 30000;
const oshiOf = o => (o && int(o.id, 1, 0xffffff) && int(o.no, 0, 999) ? { id: o.id, no: o.no } : o?.id === 0 ? { id: 0, no: 0 } : null);   // id 0＝箱推し、null＝まだ決めていない（見せない人と同じ形）

// ---- 自分のカード ----
/** key：QRに署名する鍵 */
export const newCard = ({ key = null } = {}) => ({ v: CARD_V, key, name: '', oshi: null, style: 0, bio: '', acc: null, sign: '', show: Object.fromEntries(SHOW.map(k => [k, k !== 'acc'])), warned: false });

export const freshKeys = async () => ({ key: await makeKeys() });
const hexOf = b => [...b].map(x => x.toString(16).padStart(2, '0')).join('');

/** 古い版のカードを、いまの形に直す。知らない新しい版は null */
export function migrate(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) return null;
  const v = d.v ?? 1;
  if (!int(v, 1, CARD_V)) return null;
  return d;   // 版2を作ったら、ここで 1→2 に直す
}

const pickKey = k => ({ x: k.x, y: k.y, d: k.d });
/** 人に見える項目の点検（自分のカード・QR・交換したカードで共用） */
// prev：もう保存してある中身。同じ文字のままなら、あとから選手や使えない言葉が増えても断らない
function fields(d, players, prev = null) {
  const same = (k, v) => !!prev && typeof v === 'string' && v === prev[k];
  const name = same('name', d.name) ? { ok: true, value: d.name } : checkName(d.name, players); if (!name.ok) return name;
  const bio = same('bio', d.bio) ? { ok: true, value: d.bio } : checkBio(d.bio || ''); if (!bio.ok) return bio;
  // 応援スタイル：一覧の番号か、自分の言葉（文字）
  const own = typeof d.style === 'string', style = !own || same('style', d.style) ? { ok: true, value: own || int(d.style, 1, 255) ? d.style : 0 } : checkStyle(d.style); if (!style.ok) return style;
  const acc = {}; for (const k of SNS_KEYS) { const r = checkSns(k, d.acc?.[k]); if (!r.ok) return r; if (r.value) acc[k] = r.value; }
  const web = !!prev?.acc?.web && d.acc?.web === prev.acc.web ? { ok: true, value: prev.acc.web } : checkWeb(d.acc?.web); if (!web.ok) return web; if (web.value) acc.web = web.value;
  if (d.sign && !readPen(d.sign)) return { ok: false, error: 'サインを読み取れませんでした' };
  return { ok: true, value: { name: name.value, oshi: oshiOf(d.oshi), style: style.value || 0, bio: bio.value, acc: Object.keys(acc).length ? acc : null, sign: d.sign || '' } };
}
/** 自分のカードの点検。だめなら { ok:false, error }。決めた項目だけを取り出す（知らない項目は捨てる） */
export function normalizeCard(raw, players = [], prev = null) {
  const d = migrate(raw);
  if (!d || !goodKeys(d.key)) return { ok: false, error: 'カードの形を読み取れませんでした' };
  const f = fields(d, players, prev); if (!f.ok) return f;
  return { ok: true, value: {
    v: CARD_V, key: pickKey(d.key), ...f.value,
    show: Object.fromEntries(SHOW.map(k => [k, shown(d, k)])),
    warned: !!d.warned,
  } };
}

/** 人に見せる中身だけ。見せない項目は、未入力とまったく同じ形にする（どちらだったかを残さない） */
const pickView = (c, on) => {
  const v = { name: c.name };
  if (on('oshi') && c.oshi) v.oshi = { ...c.oshi };
  if (on('style') && c.style) v.style = c.style;
  if (on('bio') && c.bio) v.bio = c.bio;
  if (on('acc') && c.acc) v.acc = { ...c.acc };
  if (on('sign') && c.sign) v.sign = c.sign;
  return v;
};
export const publicView = c => pickView(c, k => shown(c, k));
// ---- QR の中身 ----
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';   // QR が小さくなる英数字だけ
export function b32(bytes) {
  let out = '', buf = 0, n = 0;
  for (const b of bytes) { buf = (buf << 8) | b; n += 8; while (n >= 5) { n -= 5; out += B32[(buf >> n) & 31]; } buf &= (1 << n) - 1; }
  return n ? out + B32[(buf << (5 - n)) & 31] : out;
}
export function unb32(s) {
  const out = []; let buf = 0, n = 0;
  for (const c of s) { const i = B32.indexOf(c); if (i < 0) return null; buf = (buf << 5) | i; n += 5; if (n >= 8) { n -= 8; out.push((buf >> n) & 255); buf &= (1 << n) - 1; } }
  return Uint8Array.from(out);
}

// 文字：UTF-8 と UTF-16 の短いほう（日本語は UTF-16 のほうが3割ほど小さい）
function textBytes(s) {
  const a = new TextEncoder().encode(s), b = [];
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); b.push(c >> 8, c & 255); }
  return b.length < a.length ? [1, ...b] : [0, ...a];
}
function bytesText(b) {
  if (b[0] === 0) return new TextDecoder('utf-8', { fatal: true }).decode(b.slice(1));
  if (b[0] !== 1 || b.length % 2 !== 1) throw new Error('text');
  let s = ''; for (let i = 1; i < b.length; i += 2) s += String.fromCharCode(b[i] << 8 | b[i + 1]);
  return s;
}
const T0 = Date.UTC(2026, 0, 1) / 60000;
const T = { name: 1, style: 3, bio: 5, oshi: 8, own: 12, x: 13, ig: 14, sign: 15, web: 16 };   // 2・7 は やめた「はじめての試合・行った試合」、4・10・11 は やめたグッズ、9 は やめた SNS用QR、6 は やめた「ひなたプレーヤーの番号」の項目。別のものに使わない（読んでも飛ばす）
const SIG = 64, MEET = 1, OLD_SNS = 2;   // 2 は、やめた SNS用QR。別のものに使わない

/** 署名する前の中身（出した時刻つき） */
export function qrBody(view, pub, now = Date.now()) {
  const out = [QR_V, MEET], put = (t, bytes) => { out.push(t); if (bytes.length > 254) out.push(255, bytes.length >> 8, bytes.length & 255); else out.push(bytes.length); out.push(...bytes); };
  const min = Math.max(0, Math.floor(now / 60000) - T0); out.push((min >>> 24) & 255, (min >> 16) & 255, (min >> 8) & 255, min & 255);
  out.push(...pubBytes(pub));
  put(T.name, textBytes(view.name));
  if (view.oshi) put(T.oshi, [view.oshi.id >> 16, (view.oshi.id >> 8) & 255, view.oshi.id & 255, view.oshi.no >> 8, view.oshi.no & 255]);
  if (typeof view.style === 'string' && view.style) put(T.own, textBytes(view.style)); else if (view.style) put(T.style, [view.style]);
  if (view.bio) put(T.bio, textBytes(view.bio));
  for (const k of SNS_KEYS) if (view.acc?.[k]) put(T[k], new TextEncoder().encode(view.acc[k]));
  if (view.acc?.web) put(T.web, new TextEncoder().encode(view.acc.web.slice(8)));   // 「https://」は、読む側で付ける
  if (view.sign) put(T.sign, penBytes(view.sign));
  return Uint8Array.from(out);
}
/** 自分のカード → 署名つきの QR の文字（A〜Z と 2〜7）。pen：サインの点の数の上限（0 はサインなし） */
export async function encodeQr(card, now = Date.now(), pen = Infinity) {
  const view = publicView(card); if (view.sign && pen < Infinity) { view.sign = pen ? slimPen(view.sign, pen) : ''; }
  const body = qrBody(view, pubOf(card.key), now);
  return b32([...body, ...await sign(card.key, body)]);
}
const sha = async t => hexOf(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t))));
/** 報告番号：QR の公開鍵から作る10文字。ここから名前などは分からない */
export async function reportNo(pub) {
  const c = b32((await sha(`tegesapo-report|${pub}`)).match(/../g).map(x => parseInt(x, 16))).slice(0, 10); return `${c.slice(0, 5)}-${c.slice(5)}`;
}
export const isReportNo = x => /^[A-Z2-7]{5}-[A-Z2-7]{5}$/.test(x || '');

/** QR の文字 → { ok, view, pub, at } か { ok:false, why: 'broken'（署名が合わない・こわれている） | 'new' | 'bad' | 'old'（やめた SNS用QR） }。中身はもう一度すべて点検する */
export async function decodeQr(s, players = []) {
  const broken = { ok: false, why: 'broken' };
  if (typeof s !== 'string' || s.length < 20 || s.length > 6000) return broken;
  const all = unb32(s); if (!all || all.length < SIG + 38) return broken;
  if (all[0] > QR_V) return { ok: false, why: 'new' };
  const b = all.slice(0, -SIG);
  if (b[0] === 1 && b[1] === OLD_SNS) return { ok: false, why: 'old' };
  if (b[0] !== 1 || b[1] !== MEET) return broken;
  try {
    const at = (((b[2] << 24) >>> 0) + (b[3] << 16) + (b[4] << 8) + b[5] + T0) * 60000; let i = 6;
    const pub = [...b.slice(i, i + 33)].map(x => x.toString(16).padStart(2, '0')).join(''); i += 33;
    if (!await verify(pub, b, all.slice(-SIG))) return broken;
    const raw = {};
    while (i < b.length) {
      const t = b[i++]; let n = b[i++]; if (n === 255) { n = b[i] << 8 | b[i + 1]; i += 2; }
      if (!(i + n <= b.length)) return broken;
      const x = b.slice(i, i + n); i += n;
      if (t === T.name) raw.name = bytesText(x);
      else if (t === T.oshi && n === 5) raw.oshi = { id: x[0] << 16 | x[1] << 8 | x[2], no: x[3] << 8 | x[4] };
      else if (t === T.style && n === 1) raw.style = x[0];
      else if (t === T.own) raw.style = bytesText(x);
      else if (t === T.bio) raw.bio = bytesText(x);
      else if (t === T.x || t === T.ig) raw.acc = { ...raw.acc, [t === T.x ? 'x' : 'ig']: String.fromCharCode(...x) };
      else if (t === T.web) raw.acc = { ...raw.acc, web: `https://${String.fromCharCode(...x)}` };
      else if (t === T.sign) raw.sign = bytesPen(x);
      // 知らない項目は読み飛ばす
    }
    const r = fields(raw, players); if (!r.ok) return { ok: false, why: 'bad' };
    return { ok: true, view: publicView(r.value), pub, at };
  } catch { return broken; }
}
/**
 * まだ使える QR か。at は分の始まり（QR には分までしか入らない）なので、出してから最長2分。
 * 画面の QR は時計の分が変わるたびに新しくする（main.js の qrSide）ので、消える直前に読んでも、開くまでに1分の余裕がある。
 * 読む側の時計のおくれは5分まで許す
 */
export const qrAlive = (at, now = Date.now()) => now - at < QR_MINUTES * 60000 && at - now <= 5 * 60000;

// ---- 交換したカード ----
/** 相手とのしるし（公開鍵どうしから作る）。相手の公開鍵そのものは残さず、2人の組だけで決まる値にする（交換しなおしたとき同じ人だと分かるため） */
export async function friendKey(myPub, theirPub) {
  return (await sha(`tegesapo|${myPub}|${theirPub}`)).slice(0, 32);
}
const MET_MAX = 9999;
/** 会った回数（met）と、はじめて会った日（first）。日が変わってから交換したときだけ、1回ふえる。1回目のあいだは何も残さない */
export function metOf(before, day) {
  if (!before) return {};
  if (day > before.day) return { met: Math.min((before.met || 1) + 1, MET_MAX), first: before.first || before.day };
  return before.met && before.first < day ? { met: before.met, first: before.first } : {};
}
/**
 * 読み取ったカード → 登録するカード。matches：交換した日が試合の日なら、その日も残す
 * before：いま持っているその人のカード（メモ・会った回数・はじめて会った日を引き継ぐ）
 */
export function makeFriend(view, mine, matches, now = Date.now(), { before = null, rid = '' } = {}) {
  const day = todayNo(now), f = { v: CARD_V, name: view.name, day, memo: before?.memo || '', ...metOf(before, day) };
  for (const k of ['oshi', 'style', 'bio', 'acc', 'sign']) if (view[k]) f[k] = view[k];
  if (rid) f.rid = rid;
  if (matches.some(m => m.day === day)) f.game = day;
  if (sameOshi(mine, view)) f.sameOshi = true;
  return f;
}
/** 両方が推しを見せていて、同じ（箱推しどうしも） */
export const sameOshi = (a, b) => !!(a?.oshi && b?.oshi && a.oshi.id === b.oshi.id);
/** 交換したカードの点検（保存するとき・読み込むとき） */
export function normalizeFriend(raw, players = [], prev = null) {
  const bad = { ok: false, error: 'カードの形を読み取れませんでした' }, d = migrate(raw);
  if (!d || !int(d.day, 1, DAY_MAX) || d.via === 'sns') return bad;   // via：やめた「SNSで登録」。会った人としては残さない
  const r = fields(d, players, prev); if (!r.ok) return r;
  const view = publicView(r.value);
  const f = { v: CARD_V, ...view, day: d.day, memo: cleanMemo(d.memo || '') };
  if (isReportNo(d.rid)) f.rid = d.rid;
  if (int(d.game, 1, DAY_MAX)) f.game = d.game;
  if (int(d.met, 2, MET_MAX) && int(d.first, 1, d.day - 1)) Object.assign(f, { met: d.met, first: d.first });
  if (d.sameOshi === true && view.oshi) f.sameOshi = true;
  return { ok: true, value: f };
}
export { cleanText };
