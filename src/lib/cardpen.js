// 手書きのサイン（テゲサポカード）。線を、QR に入る小さな文字にする（ブラウザ・Worker・テストで共用）
//
// ・160×96 のます目に置いた点を、線ごとに並べる。点と点の間は、なめらかな曲線でつなぐ（penPaths）
// ・データの形：線の数(6ビット) → 線ごとに［点の数(7)・はじめの点 x(8) y(7)・次の点までの差 dx dy（6ビットずつ、-32〜31）…］
// ・受け取った文字は、ます目の外や余りがないかをすべて点検する。絵として描くだけで、HTML にはしない
export const PEN_W = 160, PEN_H = 96;
export const PEN_POINTS = 110;                 // 点の合計の上限（QR が細かくなりすぎないように）
const LINES = 30, EACH = 100, STEP = 31, B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

const round = (v, max) => Math.min(max, Math.max(0, Math.round(v)));
const count = lines => lines.reduce((n, l) => n + l.length, 0);

/** 形をほとんど変えずに点を減らす：両はしを結ぶ線から eps より離れた点だけを残す */
function thin(l, eps) {
  if (l.length < 3) return l;
  const [ax, ay] = l[0], [bx, by] = l.at(-1), len = Math.hypot(bx - ax, by - ay); let far = 0, at = 0;
  for (let i = 1; i < l.length - 1; i++) {
    const [x, y] = l[i], d = len ? Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / len : Math.hypot(x - ax, y - ay);
    if (d > far) { far = d; at = i; }
  }
  return far <= eps ? [l[0], l.at(-1)] : [...thin(l.slice(0, at + 1), eps).slice(0, -1), ...thin(l.slice(at), eps)];
}
/** ます目にそろえ、同じ点の続きを除き、離れすぎた点の間を埋める（差が6ビットに入るように） */
function grid(l) {
  const out = [];
  for (const p of l) {
    const x = round(p[0], PEN_W - 1), y = round(p[1], PEN_H - 1), a = out.at(-1);
    if (!a) { out.push([x, y]); continue; }
    const [ax, ay] = a, n = Math.ceil(Math.max(Math.abs(x - ax), Math.abs(y - ay)) / STEP);
    for (let i = 1; i <= n; i++) out.push([Math.round(ax + (x - ax) * i / n), Math.round(ay + (y - ay) * i / n)]);
  }
  return out;
}
const long = l => l.reduce((n, p, i) => (i ? n + Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) : 0), 0);
/** 点の合計が max に収まるまで、少しずつ粗くする。それでも多いときは、短い線から省く */
function squeeze(lines, max) {
  for (let eps = 0.5; eps < 12; eps *= 1.25) {
    const out = lines.map(l => grid(thin(l, eps)));
    if (count(out) <= max && out.every(l => l.length <= EACH)) return out;
  }
  const short = lines.reduce((a, l) => (long(l) < long(a) ? l : a));
  return lines.length > 1 ? squeeze(lines.filter(l => l !== short), max) : [grid(thin(lines[0], 12)).slice(0, Math.min(max, EACH))];
}
/** 書いた線（どんな大きさでもよい）を、形はそのままで、わくの中央にいっぱいに広げる */
function fitBox(lines) {
  const xs = lines.flat().map(p => p[0]), ys = lines.flat().map(p => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0, PAD = 3;
  const k = Math.min((PEN_W - 1 - PAD * 2) / Math.max(w, 1), (PEN_H - 1 - PAD * 2) / Math.max(h, 1));
  return lines.map(l => l.map(([x, y]) => [(x - x0 - w / 2) * k + (PEN_W - 1) / 2, (y - y0 - h / 2) * k + (PEN_H - 1) / 2]));
}
function pack(lines) {
  let bits = ''; const put = (v, n) => { bits += (v & ((1 << n) - 1)).toString(2).padStart(n, '0'); };
  put(lines.length, 6);
  for (const l of lines) { put(l.length, 7); put(l[0][0], 8); put(l[0][1], 7); for (let i = 1; i < l.length; i++) { put(l[i][0] - l[i - 1][0], 6); put(l[i][1] - l[i - 1][1], 6); } }
  bits = bits.padEnd(Math.ceil(bits.length / 6) * 6, '0');
  return bits.match(/.{6}/g).map(b => B64[parseInt(b, 2)]).join('');
}
/** 書いた線 [[[x, y], …], …] → サインの文字。何も書いていない・点だけのときは '' */
export function makePen(lines) {
  const l = lines.filter(x => x.length).slice(0, LINES), all = l.flat(); if (!all.length) return '';
  const xs = all.map(p => p[0]), ys = all.map(p => p[1]); if (Math.max(...xs) - Math.min(...xs) < 2 && Math.max(...ys) - Math.min(...ys) < 2) return '';
  return pack(squeeze(fitBox(l), PEN_POINTS));
}
/** サインの文字 → 線。形がおかしいものは null */
export function readPen(s) {
  if (typeof s !== 'string' || !s || s.length > 400) return null;
  let bits = ''; for (const c of s) { const i = B64.indexOf(c); if (i < 0) return null; bits += i.toString(2).padStart(6, '0'); }
  let at = 0; const get = n => { if (at + n > bits.length) throw new Error('pen'); const v = parseInt(bits.slice(at, at + n), 2); at += n; return v; }, diff = () => { const v = get(6); return v > 31 ? v - 64 : v; };
  try {
    const n = get(6), lines = []; if (n < 1 || n > LINES) return null;
    for (let i = 0; i < n; i++) {
      const c = get(7), l = [[get(8), get(7)]]; if (c < 1 || c > EACH) return null;
      for (let j = 1; j < c; j++) l.push([l[j - 1][0] + diff(), l[j - 1][1] + diff()]);
      if (l.some(([x, y]) => x < 0 || y < 0 || x >= PEN_W || y >= PEN_H)) return null;
      lines.push(l);
    }
    return bits.length - at < 6 && !bits.slice(at).includes('1') && count(lines) <= PEN_POINTS ? lines : null;
  } catch { return null; }
}
/** 点を max 個くらいまで減らしたサイン（QR に入りきらないとき用） */
export const slimPen = (s, max) => { const l = readPen(s); return l ? pack(squeeze(l, max)) : ''; };
/** QR に入れるときのバイト列と、その逆 */
export const penBytes = s => { const b = [...s].map(c => B64.indexOf(c).toString(2).padStart(6, '0')).join(''); return b.padEnd(Math.ceil(b.length / 8) * 8, '0').match(/.{8}/g).map(x => parseInt(x, 2)); };
export const bytesPen = b => { const t = [...b].map(x => x.toString(2).padStart(8, '0')).join('').match(/.{6}/g) || []; let s = t.map(x => B64[parseInt(x, 2)]).join(''); if (!readPen(s) && s.endsWith('A')) s = s.slice(0, -1); return s; };

/** 線 → SVG・canvas の path（線ごとに1つ）。点のところで折れないように、前後の点の向きに合わせた曲線でつなぐ */
export function penPaths(lines) {
  const f = v => +v.toFixed(1);
  return lines.map(l => {
    if (l.length === 1) return `M${l[0][0]} ${l[0][1]}h.1`;
    const dir = i => { const a = l[Math.max(0, i - 1)], b = l[Math.min(l.length - 1, i + 1)], n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / n, (b[1] - a[1]) / n]; };
    let d = `M${l[0][0]} ${l[0][1]}`;
    for (let i = 1; i < l.length; i++) {
      const [ax, ay] = l[i - 1], [bx, by] = l[i], k = Math.hypot(bx - ax, by - ay) / 3, [ux, uy] = dir(i - 1), [vx, vy] = dir(i);
      d += `C${f(ax + ux * k)} ${f(ay + uy * k)} ${f(bx - vx * k)} ${f(by - vy * k)} ${bx} ${by}`;
    }
    return d;
  });
}
