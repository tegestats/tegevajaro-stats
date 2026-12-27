// テゲサポカードの計算（ブラウザ・Worker・テストで共用。fs などは使わない）
//
// ・試合の番号＝試合の日付（2021-01-01 を 1 とした通し日数）。試合が増えても、節が変わっても、シーズンが変わってもずれない
// ・カードの形には版の番号 v を入れる。形を変えるときは CARD_V を上げて migrate に直し方を足す（古い形も読めるように。tests/card.test.js）
// ・QR に入れるのは publicView（交換用）か snsView（SNS用）で、見せる項目だけ。見せない項目は「未入力」とまったく同じ中身になる
// ・QR には電子署名を付ける（cardsign.js）。同じ人かどうかは、署名を確かめた公開鍵（pub）だけで決める
import { makeKeys, goodKeys, pubOf, pubBytes, sign, verify } from './cardsign.js';
import { checkName, checkBio, checkHinata, cleanMemo, cleanText } from './cardtext.js';

export { makeKeys, pubOf } from './cardsign.js';
export const CARD_V = 1, QR_V = 1;
export const QR_MINUTES = 30, FRIEND_MAX = 500, GOODS_MAX = 20, TRADE_MAX = 10, MATCH_MAX = 1500;
export const SHOW = ['oshi', 'first', 'style', 'goods', 'bio', 'hp', 'trade'];
const shown = (c, k) => (k === 'trade' ? c.show?.trade === true : c.show?.[k] !== false);   // グッズの交換だけは、選ぶまで見せない
export const SNS_SHOW = ['oshi', 'style', 'goods', 'bio', 'hp'];   // SNS用には、行った試合・はじめての試合は入れない
export const PRE = 0;                     // はじめての試合が、J参入（2021年）より前

const DAY = 86400e3, EPOCH = Date.UTC(2020, 11, 31);
export const dayOf = date => Math.round((Date.parse(date + 'T00:00:00Z') - EPOCH) / DAY);
export const dateOf = day => new Date(EPOCH + day * DAY).toISOString().slice(0, 10);
/** 日本時間の今日の番号 */
export const todayNo = (now = Date.now()) => dayOf(new Date(now + 9 * 3600e3).toISOString().slice(0, 10));

const int = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
const ints = (a, min, max, cap) => [...new Set((Array.isArray(a) ? a : []).filter(v => int(v, min, max)))].slice(0, cap);
const DAY_MAX = 30000, GID = 65535;
// 「ゆずれる」「さがしてる」：[グッズの番号, 選手の番号（選手別でないものは 0）]
const pairs = a => { const seen = new Set(); return (Array.isArray(a) ? a : []).filter(x => Array.isArray(x) && int(x[0], 1, GID) && int(x[1], 0, 0xffffff) && !seen.has(x.join()) && seen.add(x.join())).slice(0, TRADE_MAX).map(x => [x[0], x[1]]).sort((x, y) => x[0] - y[0] || x[1] - y[1]); };
const has = (l, g, p) => (l || []).some(x => x[0] === g && x[1] === p);
const oshiOf = o => (o && int(o.id, 1, 0xffffff) && int(o.no, 0, 999) ? { id: o.id, no: o.no } : o?.id === 0 ? { id: 0, no: 0 } : null);   // id 0＝箱推し、null＝まだ決めていない（見せない人と同じ形）

// ---- 自分のカード ----
/** key：交換用QRの鍵、sk：SNS用QRの鍵（別の鍵）、ln と link：「SNSで知り合った人に会ったとき、私だとわかるようにする」（はじめは しない） */
export const newCard = ({ key = null, sk = null, ln = '' } = {}) => ({ v: CARD_V, key, sk, ln, link: false, name: '', oshi: null, first: null, m: [], ms: [], mAsk: false, mDef: false,
  style: 0, goods: [], bio: '', hp: null, hpAsk: 0, give: [], want: [], show: Object.fromEntries(SHOW.map(k => [k, k !== 'trade'])), sns: Object.fromEntries(SNS_SHOW.map(k => [k, false])), skip: [], warned: false });

export const freshKeys = async () => ({ key: await makeKeys(), sk: await makeKeys(), ln: hexOf(crypto.getRandomValues(new Uint8Array(16))) });
const hexOf = b => [...b].map(x => x.toString(16).padStart(2, '0')).join(''), HEX32 = /^[0-9a-f]{32}$/;

/** 古い版のカードを、いまの形に直す。知らない新しい版は null */
export function migrate(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) return null;
  const v = d.v ?? 1;
  if (!int(v, 1, CARD_V)) return null;
  return d;   // 版2を作ったら、ここで 1→2 に直す
}

const pickKey = k => ({ x: k.x, y: k.y, d: k.d });
/** 人に見える項目の点検（自分のカード・QR・友達のカードで共用） */
// prev：もう保存してある中身。同じ文字のままなら、あとから選手や使えない言葉が増えても断らない
function fields(d, players, prev = null) {
  const same = (k, v) => !!prev && typeof v === 'string' && v === prev[k];
  const name = same('name', d.name) ? { ok: true, value: d.name } : checkName(d.name, players); if (!name.ok) return name;
  const bio = same('bio', d.bio) ? { ok: true, value: d.bio } : checkBio(d.bio || ''); if (!bio.ok) return bio;
  let hp = null;
  if (d.hp) {
    const old = prev?.hp && d.hp.no === prev.hp.no && (d.hp.back || '') === prev.hp.back;
    const r = old ? { ok: true, value: { no: d.hp.no, back: prev.hp.back } } : checkHinata(d.hp.no, d.hp.back || '', players); if (!r.ok) return r;
    if (!int(d.hp.s, 2026, 2200)) return { ok: false, error: 'シーズンを読み取れませんでした' };
    hp = { ...r.value, s: d.hp.s };
  }
  return { ok: true, value: { name: name.value, oshi: oshiOf(d.oshi), first: d.first === PRE || int(d.first, 1, DAY_MAX) ? d.first : null,
    style: int(d.style, 1, 255) ? d.style : 0, goods: ints(d.goods, 1, GID, GOODS_MAX).sort((a, b) => a - b), bio: bio.value, hp } };
}
/** 自分のカードの点検。だめなら { ok:false, error }。決めた項目だけを取り出す（知らない項目は捨てる） */
export function normalizeCard(raw, players = [], prev = null) {
  const d = migrate(raw);
  if (!d || !goodKeys(d.key) || !goodKeys(d.sk) || d.key.x === d.sk.x || !HEX32.test(d.ln || '')) return { ok: false, error: 'カードの形を読み取れませんでした' };
  const f = fields(d, players, prev); if (!f.ok) return f;
  const m = ints(d.m, 1, DAY_MAX, MATCH_MAX).sort((a, b) => a - b), set = new Set(m);
  return { ok: true, value: {
    v: CARD_V, key: pickKey(d.key), sk: pickKey(d.sk), ln: d.ln, link: d.link === true, ...f.value,
    m, ms: ints(d.ms, 1, DAY_MAX, MATCH_MAX).filter(x => set.has(x)).sort((a, b) => a - b), mAsk: !!d.mAsk, mDef: !!d.mDef,
    hpAsk: int(d.hpAsk, 0, 2200) ? d.hpAsk : 0,
    give: pairs(d.give), want: pairs(d.want).filter(([g, p]) => !p || !has(pairs(d.give), g, p)),
    show: Object.fromEntries(SHOW.map(k => [k, shown(d, k)])), sns: Object.fromEntries(SNS_SHOW.map(k => [k, d.sns?.[k] === true])),
    skip: (Array.isArray(d.skip) ? d.skip : []).filter(k => ['first', 'm', 'style', 'goods', 'bio', 'hp'].includes(k)).slice(0, 6), warned: !!d.warned,
  } };
}

/** 人に見せる中身だけ。見せない項目は、未入力とまったく同じ形にする（どちらだったかを残さない） */
const pickView = (c, on) => {
  const v = { name: c.name };
  if (on('oshi') && c.oshi) v.oshi = { ...c.oshi };
  if (on('first') && c.first !== null && c.first !== undefined) v.first = c.first;
  if (on('style') && c.style) v.style = c.style;
  if (on('goods') && c.goods?.length) v.goods = [...c.goods];
  if (on('bio') && c.bio) v.bio = c.bio;
  if (on('hp') && c.hp) v.hp = { ...c.hp };
  return v;
};
export function publicView(c) {
  const v = pickView(c, k => shown(c, k));
  if (shown(c, 'trade')) { if (c.give?.length) v.give = c.give.map(x => [...x]); if (c.want?.length) v.want = c.want.map(x => [...x]); }
  if (c.ms?.length) v.ms = [...c.ms];
  return v;
}
/** SNS用：SNS用に「見せる」を選んだものだけ。行った試合・はじめての試合は、いつも入れない */
export const snsView = c => pickView(c, k => SNS_SHOW.includes(k) && c.sns?.[k] === true);

// ---- グッズの交換 ----
/**
 * 自分の一覧（見せていなくてもよい）と、相手の「ゆずれる」「さがしてる」を比べる
 * both：同じ商品の中で、おたがいに合ったもの [{ g, out（自分がゆずる選手）, in（もらう選手） }]。gets：相手がゆずれるものだけ合ったもの
 * 相手がさがしているものだけ合ったときは、何も返さない（相手の画面に「相手がゆずれるもの」として出る）
 */
export function matchTrade(mine, theirs) {
  const inn = (theirs?.give || []).filter(([g, p]) => has(mine?.want, g, p)), out = (theirs?.want || []).filter(([g, p]) => has(mine?.give, g, p)), of = (l, g) => l.filter(x => x[0] === g).map(x => x[1]);
  const both = [...new Set(inn.map(x => x[0]))].filter(g => of(out, g).length).map(g => ({ g, out: of(out, g), in: of(inn, g) }));
  return { both, gets: inn.filter(x => !both.some(b => b.g === x[0])) };
}

// ---- 集計・称号 ----
/** matches: [{ day, gf, ga }]。はじめての試合の日から until の日までの 試合・勝ち・ゴール（延長の勝ちは勝ち・PK戦は分け。歴史のページと同じ） */
export function statsSince(matches, first, until = DAY_MAX) {
  const l = matches.filter(m => m.gf !== null && m.gf !== undefined && m.day >= first && m.day <= until);
  return { p: l.length, w: l.filter(m => m.gf > m.ga).length, g: l.reduce((s, m) => s + m.gf, 0) };
}
const ERAS = [['2022-01-01', '2021'], ['2023-01-01', '2022'], ['2024-01-01', '2023'], ['2025-01-01', '2024'], ['2026-01-01', '2025'], ['2026-08-01', '2026s'], ['2027-08-01', '2026']].map(([d, k]) => [dayOf(d), k]);
// 「夜明け前から…」「J2の波に…」「てげてげ応援中…」のかわりの3つ（pre・2026・下の none）は仮。本人が案から選ぶ
export const ERA_TITLES = { pre: 'J参入を見届けた仲間', 2021: 'Jの扉を開けた仲間', 2022: 'J3の旅の道連れ', 2023: '気づけば沼の住人', 2024: '昇格前夜の見張り番', 2025: '昇格切符の目撃者', '2026s': '百年構想の冒険者', 2026: 'J2をともに歩く人' };
export const OTHER_TITLES = { box: 'まるごと愛する人', oshi: '推しに一直線の人', goods: '持ち物に愛がある人', none: 'テゲサポのひとり' };
/** 称号の番号。はじめての試合（見せるとき）→ 応援スタイル → グッズ → 推し の順に、あるものから付ける */
export function titleKey(view) {
  if (view.first === PRE) return 'e:pre';
  if (view.first) { const e = ERAS.find(([d]) => view.first < d); return e ? 'e:' + e[1] : 'y:' + (Number(dateOf(view.first).slice(0, 4)) - (Number(dateOf(view.first).slice(5, 7)) < 8 ? 1 : 0)); }
  if (view.style) return 's:' + view.style;
  if (view.goods?.length) return 'o:goods';
  return view.oshi ? (view.oshi.id ? 'o:oshi' : 'o:box') : 'o:none';
}
export function titleText(key, styles = []) {
  const [k, v] = String(key).split(':');
  if (k === 'e' && Object.hasOwn(ERA_TITLES, v)) return ERA_TITLES[v];
  if (k === 'y' && /^20\d\d$/.test(v)) return `${v}/${String(Number(v) + 1).slice(2)}からの新しい風`;
  if (k === 's') return styles.find(s => String(s.id) === v)?.title || OTHER_TITLES.none;
  return Object.hasOwn(OTHER_TITLES, v) ? OTHER_TITLES[v] : OTHER_TITLES.none;
}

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
// 試合：前の試合からの日数を4ビットずつ（1〜14日はそのまま、15 のあとに16ビットで大きい間隔）。0 は終わり
function daysBytes(days) {
  const nib = []; let prev = 0;
  for (const d of days) {
    const g = d - prev; prev = d;
    if (g < 15) nib.push(g); else nib.push(15, (g >> 12) & 15, (g >> 8) & 15, (g >> 4) & 15, g & 15);
  }
  if (nib.length % 2) nib.push(0);
  const out = []; for (let i = 0; i < nib.length; i += 2) out.push(nib[i] << 4 | nib[i + 1]);
  return out;
}
function bytesDays(b) {
  const nib = [...b].flatMap(x => [x >> 4, x & 15]), out = []; let d = 0, i = 0;
  while (i < nib.length) {
    const g = nib[i++]; if (g === 0) break;
    if (g < 15) d += g; else { if (i + 4 > nib.length) throw new Error('days'); d += nib[i] << 12 | nib[i + 1] << 8 | nib[i + 2] << 4 | nib[i + 3]; i += 4; }
    if (d > DAY_MAX || out.length >= MATCH_MAX) throw new Error('days');
    out.push(d);
  }
  return out;
}
const T0 = Date.UTC(2026, 0, 1) / 60000;
// グッズの番号：小さい順にならべて、前との差を7ビットずつ
function idsBytes(ids) { const out = []; let prev = 0; for (const x of [...ids].sort((a, b) => a - b)) { let d = x - prev; prev = x; while (d > 127) { out.push(128 | d & 127); d >>= 7; } out.push(d); } return out; }
function bytesIds(b) { const out = []; let v = 0, n = 0, prev = 0; for (const x of b) { v |= (x & 127) << n; n += 7; if (n > 21) throw new Error('ids'); if (x < 128) { prev += v; out.push(prev); v = n = 0; } } return out; }
// 交換：商品ごとに 番号2・ゆずれる数・さがしてる数・選手の番号3つずつ
function tradeBytes(give = [], want = []) {
  const out = [];
  for (const g of [...new Set([...give, ...want].map(x => x[0]))].sort((a, b) => a - b)) { const l = [give, want].map(x => x.filter(y => y[0] === g)); out.push(g >> 8, g & 255, l[0].length << 4 | l[1].length, ...l.flat().flatMap(([, p]) => [p >> 16, (p >> 8) & 255, p & 255])); }
  return out;
}
function bytesTrade(b) {
  const give = [], want = []; let i = 0;
  while (i < b.length) { const g = b[i] << 8 | b[i + 1], n = b[i + 2] >> 4, m = b[i + 2] & 15; i += 3; for (let k = 0; k < n + m; k++, i += 3) { if (i + 3 > b.length) throw new Error('trade'); (k < n ? give : want).push([g, b[i] << 16 | b[i + 1] << 8 | b[i + 2]]); } }
  return { give: pairs(give), want: pairs(want) };
}
const T = { name: 1, first: 2, style: 3, goodsOld: 4, bio: 5, hp: 6, ms: 7, oshi: 8, link: 9, goods: 10, trade: 11 };   // goodsOld：番号が255までだったころの形（読むだけ）
const SIG = 64, KIND = { meet: 1, sns: 2 };

/** 署名する前の中身。kind：'meet'（交換用。出した時刻つき）か 'sns'（期限なし） */
export function qrBody(view, pub, kind = 'meet', now = Date.now(), link = '') {
  const out = [QR_V, KIND[kind]], put = (t, bytes) => { out.push(t); if (bytes.length > 254) out.push(255, bytes.length >> 8, bytes.length & 255); else out.push(bytes.length); out.push(...bytes); };
  if (kind === 'meet') { const min = Math.max(0, Math.floor(now / 60000) - T0); out.push((min >>> 24) & 255, (min >> 16) & 255, (min >> 8) & 255, min & 255); }
  out.push(...pubBytes(pub));
  put(T.name, textBytes(view.name));
  if (view.oshi) put(T.oshi, [view.oshi.id >> 16, (view.oshi.id >> 8) & 255, view.oshi.id & 255, view.oshi.no >> 8, view.oshi.no & 255]);
  if (view.first !== undefined) put(T.first, [view.first >> 8, view.first & 255]);
  if (view.style) put(T.style, [view.style]);
  if (view.goods?.length) put(T.goods, idsBytes(view.goods));
  if (kind === 'meet' && (view.give?.length || view.want?.length)) put(T.trade, tradeBytes(view.give, view.want));
  if (view.bio) put(T.bio, textBytes(view.bio));
  if (view.hp) put(T.hp, [view.hp.no >> 8, view.hp.no & 255, view.hp.s - 2000, ...new TextEncoder().encode(view.hp.back)]);
  if (view.ms?.length) put(T.ms, daysBytes(view.ms));
  if (link) put(T.link, link.match(/../g).map(x => parseInt(x, 16)));
  return Uint8Array.from(out);
}
/** 自分のカード → 署名つきの QR の文字（A〜Z と 2〜7） */
// SNS用は別の鍵で署名する。本人が選んだとき（link）だけ、2つの QR がつながる手がかりを入れる：
//   SNS用QR には「交換用の公開鍵＋でたらめな数 ln」のハッシュ、交換用QR には ln。両方を読んだ人だけが、同じ人だと確かめられる
//   交換用の公開鍵は交換用の署名で本物と確かめるので、ほかの人のハッシュを写しても、その人になりすまして会うことはできない
export async function encodeQr(card, kind = 'meet', now = Date.now()) {
  const sns = kind === 'sns', k = sns ? card.sk : card.key, link = !card.link ? '' : sns ? await linkOf(pubOf(card.key), card.ln) : card.ln;
  const body = qrBody(sns ? snsView(card) : publicView(card), pubOf(k), kind, now, link);
  return b32([...body, ...await sign(k, body)]);
}
const sha = async t => hexOf(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t))));
const linkOf = async (pub, ln) => (await sha(`tegesapo-link|${pub}|${ln}`)).slice(0, 32);
/** 報告番号：QR の公開鍵から作る10文字。ここから名前などは分からない */
export async function reportNo(pub) {
  const c = b32((await sha(`tegesapo-report|${pub}`)).match(/../g).map(x => parseInt(x, 16))).slice(0, 10); return `${c.slice(0, 5)}-${c.slice(5)}`;
}
export const isReportNo = x => /^[A-Z2-7]{5}-[A-Z2-7]{5}$/.test(x || '');

/** QR の文字 → { ok, kind, view, pub, at, link（つながる手がかり。ない人は ''） } か { ok:false, why: 'broken'（署名が合わない・こわれている） | 'new' | 'bad' }。中身はもう一度すべて点検する */
export async function decodeQr(s, players = []) {
  const broken = { ok: false, why: 'broken' };
  if (typeof s !== 'string' || s.length < 20 || s.length > 6000) return broken;
  const all = unb32(s); if (!all || all.length < SIG + 38) return broken;
  if (all[0] > QR_V) return { ok: false, why: 'new' };
  const b = all.slice(0, -SIG), kind = b[1] === KIND.meet ? 'meet' : b[1] === KIND.sns ? 'sns' : '';
  if (b[0] !== 1 || !kind) return broken;
  try {
    let i = 2, at = 0;
    if (kind === 'meet') { at = (((b[2] << 24) >>> 0) + (b[3] << 16) + (b[4] << 8) + b[5] + T0) * 60000; i = 6; }
    const pub = [...b.slice(i, i + 33)].map(x => x.toString(16).padStart(2, '0')).join(''); i += 33;
    if (!await verify(pub, b, all.slice(-SIG))) return broken;
    const raw = {}; let trade = {};
    while (i < b.length) {
      const t = b[i++]; let n = b[i++]; if (n === 255) { n = b[i] << 8 | b[i + 1]; i += 2; }
      if (!(i + n <= b.length)) return broken;
      const x = b.slice(i, i + n); i += n;
      if (t === T.name) raw.name = bytesText(x);
      else if (t === T.oshi && n === 5) raw.oshi = { id: x[0] << 16 | x[1] << 8 | x[2], no: x[3] << 8 | x[4] };
      else if (t === T.first && n === 2 && kind === 'meet') raw.first = x[0] << 8 | x[1];
      else if (t === T.style && n === 1) raw.style = x[0];
      else if (t === T.goodsOld) raw.goods = [...x];
      else if (t === T.goods) raw.goods = bytesIds(x);
      else if (t === T.trade && kind === 'meet') trade = bytesTrade(x);
      else if (t === T.bio) raw.bio = bytesText(x);
      else if (t === T.hp && n >= 3) raw.hp = { no: x[0] << 8 | x[1], s: 2000 + x[2], back: String.fromCharCode(...x.slice(3)) };
      else if (t === T.link && n === 16) raw.link = hexOf(x);
      else if (t === T.ms && kind === 'meet') raw.ms = bytesDays(x);
      // 知らない項目は読み飛ばす
    }
    const r = fields(raw, players); if (!r.ok) return { ok: false, why: 'bad' };
    return { ok: true, kind, view: publicView({ ...r.value, ms: raw.ms, ...trade, show: { trade: true } }), pub, at, link: !raw.link ? '' : kind === 'sns' ? raw.link : await linkOf(pub, raw.link) };
  } catch { return broken; }
}
/** 出してから30分以内か（スマホの時計のずれを5分まで許す） */
export const qrAlive = (at, now = Date.now()) => now - at <= QR_MINUTES * 60000 + 59999 && at - now <= 5 * 60000;

// ---- 友達のカード ----
/** 両方が「見せる」にした試合だけ。勝った試合から順に（同じ結果なら新しい順） */
export function commonDays(mine, theirs, matches) {
  const a = new Set(mine || []), by = new Map(matches.map(m => [m.day, m]));
  const rank = d => { const m = by.get(d); return !m || m.gf === null || m.gf === undefined ? 2 : m.gf > m.ga ? 0 : m.gf === m.ga ? 1 : 3; };
  return (theirs || []).filter(d => a.has(d) && by.has(d)).sort((x, y) => rank(x) - rank(y) || y - x);
}
/** 相手とのしるし（公開鍵どうしから作る）。相手の公開鍵そのものは残さず、2人の組だけで決まる値にする（交換しなおしたとき同じ人だと分かるため） */
export async function friendKey(myPub, theirPub) {
  return (await sha(`tegesapo|${myPub}|${theirPub}`)).slice(0, 32);
}
/** つながる手がかりも、自分の鍵と混ぜてから残す（ほかの人の持っているカードとは比べられない） */
export const linkKey = async (myPub, link) => (link ? friendKey(myPub, 'link|' + link) : '');
/**
 * 読み取ったカード → 登録するカード。数字も一緒だった試合も、この時点で止める。共通しなかった試合は入れない
 * kind 'sns'：「SNSで登録」（via・sday）。before：いま持っているその人のカード
 */
export function makeFriend(view, mine, matches, now = Date.now(), { kind = 'meet', before = null, rid = '', lk = '' } = {}) {
  const day = todayNo(now), f = { v: CARD_V, name: view.name, title: titleKey(view), day, memo: before?.memo || '' };
  // 会って交換した人のカードは、SNS用QRを読んでも変えない
  if (kind === 'sns' && before && before.via !== 'sns') return before;
  for (const k of ['oshi', 'style', 'goods', 'bio', 'hp']) if (view[k]) f[k] = view[k];
  if (rid) f.rid = rid;
  if (lk) f.lk = lk;
  if (before?.sday) f.sday = before.sday;
  if (kind === 'sns') { f.via = 'sns'; f.sday = before?.sday || day; }
  else {
    if (view.first !== undefined) { f.first = view.first; f.stats = statsSince(matches, view.first, day); }
    const common = commonDays(mine?.ms, view.ms, matches); if (common.length) f.common = common;
    if (matches.some(m => m.day === day)) f.game = day;
  }
  if (sameOshi(mine, view)) f.sameOshi = true;
  const g = (mine?.goods || []).filter(x => view.goods?.includes(x)); if (g.length) f.sameGoods = g;
  return f;
}
/** 両方が推しを見せていて、同じ（箱推しどうしも） */
export const sameOshi = (a, b) => !!(a?.oshi && b?.oshi && a.oshi.id === b.oshi.id);
/** 友達のカードの点検（保存するとき・読み込むとき） */
export function normalizeFriend(raw, players = [], prev = null) {
  const bad = { ok: false, error: 'カードの形を読み取れませんでした' }, d = migrate(raw);
  if (!d || !int(d.day, 1, DAY_MAX)) return bad;
  const r = fields(d, players, prev); if (!r.ok) return r;
  const sns = d.via === 'sns'; if (sns) r.value.first = null;
  const view = publicView(r.value);
  const f = { v: CARD_V, ...view, title: /^[a-z]:[a-z0-9]{1,5}$/.test(d.title || '') ? d.title : titleKey(view), day: d.day, memo: cleanMemo(d.memo || '') };
  if (isReportNo(d.rid)) f.rid = d.rid;
  if (HEX32.test(d.lk || '')) f.lk = d.lk;
  if (int(d.sday, 1, DAY_MAX)) f.sday = d.sday;
  if (sns) f.via = 'sns';
  else {
    const s = d.stats;
    if (view.first !== undefined && s && ['p', 'w', 'g'].every(k => int(s[k], 0, 99999))) f.stats = { p: s.p, w: s.w, g: s.g };
    const common = ints(d.common, 1, DAY_MAX, MATCH_MAX); if (common.length) f.common = common;
    if (int(d.game, 1, DAY_MAX)) f.game = d.game;
  }
  if (d.sameOshi === true && view.oshi) f.sameOshi = true;
  const g = ints(d.sameGoods, 1, GID, GOODS_MAX).filter(x => view.goods?.includes(x)); if (g.length) f.sameGoods = g;
  return { ok: true, value: f };
}
export { cleanText };
