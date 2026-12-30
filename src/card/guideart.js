// 遊び方のイラスト（オリジナルの絵。文字は入れない：英語でもそのまま使えるように）。どれも SVG の文字列で返す
// 人の服は、背番号のシャツの絵（shirtart.js）。実際のユニフォームやエンブレムは使わない
import { BODY, LINES, LINE_W, NUM_W } from './shirtart.js';
import { numLayout, GLINT, HEART } from './view.js';

const PINK = '#E62E8B', PALE = '#FFF1F8', MID = '#F9C3DD', INK = '#3A3236', SKIN = '#FFE0CB', ROSE = '#F58FCB', LILAC = '#F39AE0';
const g = (x, y, k, ...a) => `<g transform="translate(${x} ${y}) scale(${k})">${a.join('')}</g>`;
const turn = (deg, x, y, ...a) => `<g transform="rotate(${deg} ${x} ${y})">${a.join('')}</g>`;
const box = (x, y, w, h, r, fill, more = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${more}/>`;
const dot = (x, y, r, fill, more = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${more}/>`;
const line = (d, color = INK, w = 3) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const glint = (x, y, s, fill = PINK) => g(x, y, s / 100, `<path d="${GLINT}" fill="${fill}"/>`);
const heart = (x, y, s, fill = PINK) => g(x - s * 0.3, y - s * 0.34, s / 44, `<g transform="translate(-17 -13)"><path d="${HEART}" fill="${fill}"/></g>`);
const svg = (w, h, ...a) => `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true" focusable="false">${a.join('')}</svg>`;

/** 背番号のシャツ。body・num：シャツと番号の色 */
function shirt(x, y, size, no, body = '#FFFFFF', num = '#FFFFFF') {
  const { ds, k, x: nx, y: ny } = numLayout(no), put = a => ds.map(([d, dx]) => `<path d="${d}" transform="translate(${dx} 0)" ${a}/>`).join('');
  return g(x, y, size / 100, `<path d="${BODY}" fill="${body}"/><path d="${LINES}" fill="#111111" fill-rule="evenodd" stroke="#111111" stroke-width="${LINE_W}"/>`,
    g(nx, ny, k, put(`fill="none" stroke="#111111" stroke-width="${NUM_W}" stroke-linejoin="round"`), put(`fill="${num}"`)));
}
/** カード（63.5×89 の形）。rim：枠の色、back：裏向き */
function card(x, y, w, { no = 12, rim = MID, back = false } = {}) {
  const h = w * 1.4, p = w * 0.045, face = box(x, y, w, h, w * 0.08, rim) + box(x + p, y + p, w - p * 2, h - p * 2, w * 0.05, back ? '#FDE0EE' : '#FFFFFF');
  if (back) return face + heart(x + w / 2, y + h / 2, w * 0.42) + glint(x + w * 0.14, y + h * 0.16, w * 0.14, MID) + glint(x + w * 0.72, y + h * 0.74, w * 0.14, MID);
  return face + box(x + w * 0.2, y + h * 0.17, w * 0.6, h * 0.1, h * 0.05, INK) + line(`M${x + w * 0.28} ${y + h * 0.43}q${w * 0.07} ${-h * 0.09} ${w * 0.12} 0t${w * 0.12} 0t${w * 0.12} 0t${w * 0.1} ${-h * 0.03}`, INK, w * 0.025)
    + box(x + w * 0.1, y + h * 0.58, w * 0.8, h * 0.33, w * 0.05, PALE) + shirt(x + w * 0.14, y + h * 0.62, w * 0.34, no, '#FFFFFF', PINK) + box(x + w * 0.54, y + h * 0.67, w * 0.3, h * 0.045, h * 0.02, MID) + box(x + w * 0.54, y + h * 0.77, w * 0.22, h * 0.045, h * 0.02, MID);
}
// 本物のQRではない（読んでも何も出ない）見本の模様
const CELLS = ['4.6.8', '5.7', '4.8', '0.2.4.5.8.10.12', '1.3.6.7.9.11', '0.4.5.8.10', '2.3.6.9.12', '1.4.7.8.11', '4.6.9.10.12', '5.8.11', '4.7.9.12', '6.8.10', '4.5.9.11.12'];
function qr(x, y, s) {
  const c = s / 13, eye = (a, b) => box(x + a * c, y + b * c, c * 4, c * 4, c * 0.6, INK) + box(x + (a + 0.8) * c, y + (b + 0.8) * c, c * 2.4, c * 2.4, c * 0.3, '#FFFFFF') + box(x + (a + 1.4) * c, y + (b + 1.4) * c, c * 1.2, c * 1.2, 0, INK);
  return CELLS.map((r, j) => r.split('.').map(Number).filter(i => !((i < 5 && j < 5) || (i > 7 && j < 5) || (i < 5 && j > 7))).map(i => box(x + i * c, y + j * c, c, c, 0, INK)).join('')).join('') + eye(0, 0) + eye(9, 0) + eye(0, 9);
}
/** スマホ。中の絵は、画面の左上を 0,0・幅を 100 とした大きさで描く */
const phone = (x, y, w, ...inside) => box(x, y, w, w * 1.9, w * 0.14, INK) + box(x + w * 0.06, y + w * 0.06, w * 0.88, w * 1.78, w * 0.09, '#FFFFFF') + g(x + w * 0.06, y + w * 0.06, (w * 0.88) / 100, ...inside);
const button = (y, icon = '') => box(8, y, 84, 24, 12, PINK) + icon;
/** 押しているしるし：広がる輪と、指 */
const tap = (x, y, k = 1) => g(x, y, k, `<circle r="13" fill="none" stroke="${PINK}" stroke-width="3"/><circle r="22" fill="none" stroke="${MID}" stroke-width="3"/>`,
  `<path d="M-5 2a6 6 0 0112 0v16l12 3q7 2 6 9l-2 14q-1 6-7 6H4q-4 0-7-4l-11-16q-3-5 1-7 4-2 7 2l1 2z" fill="${SKIN}" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>`);
const HAIR = [
  'M27 27C24 6 38 1 51 1S77 6 73 27C70 18 64 15 57 14 46 17 33 16 27 27Z',
  'M26 40C19 10 33 1 50 1S81 10 74 40L68 42C71 28 68 19 60 14 50 20 38 20 33 22 31 28 31 34 32 42Z',
];
/** 人（胸から上）。100×118 の中の絵。happy：目を細めて笑う */
function person(x, y, k, { no = 12, hair = 0, color = '#5B4A45', happy = false } = {}) {
  const eye = happy ? line('M37 28q4-5 8 0M55 28q4-5 8 0', INK, 2.6) : dot(41, 28, 2.8, INK) + dot(59, 28, 2.8, INK);
  return g(x, y, k, box(42, 40, 16, 16, 6, SKIN), shirt(4, 42, 92, no, '#FFFFFF', PINK), dot(50, 26, 23, SKIN), `<path d="${HAIR[hair]}" fill="${color}"/>`, eye, dot(34, 34, 3.6, MID), dot(66, 34, 3.6, MID),
    happy ? `<path d="M42 35h16q-1 9-8 9t-8-9z" fill="${PINK}"/>` : line('M44 36q6 5 12 0', INK, 2.6));
}
const A = { no: 12, hair: 0 }, B = { no: 4, hair: 1, color: '#8A5A3C' };
/** つながっているしるし（矢印は使わない） */
const dots = (x, y) => [-9, 0, 9].map((d) => dot(x + d, y, 3, PINK)).join('');
const scene = (...a) => svg(320, 190, box(0, 0, 320, 190, 16, PALE), ...a);

// ---- 3つのステップの小さな絵（カードの画面と、遊び方の上に出す） ----
const pencil = (x, y, k) => g(x, y, k, turn(40, 0, 0, box(-5, -34, 10, 8, 3, MID), box(-5, -27, 10, 30, 0, PINK), `<path d="M-5 3h10L0 14z" fill="${SKIN}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>`));
export const stepMake = () => svg(100, 80, card(28, 6, 48, { no: 12 }), pencil(80, 56, 1));
export const stepSwap = () => svg(100, 80, turn(-8, 26, 42, phone(10, 12, 32, g(16, 50, 1, qr(0, 0, 68)))), turn(8, 74, 42, phone(58, 12, 32, g(20, 40, 0.6, card(0, 0, 100, { no: 4 })))), heart(50, 16, 14));
export const stepKeep = () => svg(100, 80, turn(-14, 50, 80, card(14, 14, 36, { no: 3, rim: ROSE })), turn(12, 50, 80, card(50, 14, 36, { no: 4, rim: LILAC })), card(31, 8, 38, { no: 12, rim: PINK }), glint(80, 2, 14), glint(6, 6, 11));

// ---- 遊び方のページの絵 ----
export const make = () => scene(person(14, 46, 1.2, { ...A, happy: true }), card(168, 16, 112, { no: 12 }), pencil(284, 118, 1.7), glint(148, 22, 20), glint(140, 120, 14, MID));
export const show = () => scene(phone(56, 14, 84, g(12, 20, 0.76, card(0, 0, 100, { no: 12 }))), tap(104, 84, 0.95), phone(186, 14, 84, g(10, 40, 1, qr(0, 0, 80)), box(26, 140, 48, 10, 5, MID)), dots(163, 100));
export const read = () => scene(person(-4, 62, 1.1, { ...B }), phone(86, 48, 62, g(12, 40, 1, qr(0, 0, 76))), person(212, 62, 1.1, { ...A }), phone(172, 48, 62, g(14, 42, 1, qr(0, 0, 72)), line('M4 60V32H32M68 32H96V60M96 98v28H68M32 126H4V98', PINK, 6)), dots(160, 90));
export const open = () => scene(turn(-6, 92, 100, card(44, 24, 98, { back: true })), tap(122, 134, 0.8), turn(5, 236, 100, card(188, 24, 98, { no: 4, rim: PINK })), glint(164, 20, 22), glint(292, 30, 18), glint(168, 140, 16, MID), heart(290, 160, 16));
export const both = () => scene(person(14, 52, 1.2, { ...B, happy: true }), person(186, 52, 1.2, { ...A, happy: true }), turn(-8, 134, 110, card(112, 72, 46, { no: 12 })), turn(8, 186, 110, card(162, 72, 46, { no: 4 })), heart(160, 34, 26), glint(120, 16, 16), glint(186, 14, 16));
export const book = () => scene(box(46, 18, 228, 154, 12, '#FFFFFF', `stroke="${MID}" stroke-width="3"`), box(62, 30, 70, 8, 4, PINK), ...[[62, 5, MID], [116, 10, ROSE], [170, 9, LILAC], [224, 24, MID]].map(([x, no, rim]) => card(x, 46, 40, { no, rim })), box(62, 112, 54, 8, 4, PINK), ...[[62, 15, LILAC], [116, 6, MID]].map(([x, no, rim]) => g(0, 0, 1, card(x, 126, 28, { no, rim }))), turn(12, 250, 140, line('M236 132a13 13 0 1026 0a13 13 0 10-26 0M259 142l12 12', PINK, 5)));
const DEEP = [['#FEF6FA', '#FFFFFF', '#F9BAD7'], ['#FBDFEC', '#FCE3EF', PINK], ['#F7C1DB', '#F5A0CA', '#FFFFFF'], [PINK, PINK, '#FFFFFF']];
export const numbers = () => scene(...DEEP.map(([t, b, n], i) => box(14 + i * 74, 52, 68, 86, 12, t, i ? '' : `stroke="${MID}" stroke-width="2"`) + shirt(18 + i * 74, 62, 60, 12, b, n)), ...[1, 2, 3, 5].map((n, i) => Array.from({ length: n }, (_, j) => dot(48 + i * 74 + (j - (n - 1) / 2) * 12, 34, 4.5, PINK)).join('')), glint(284, 58, 14, '#FFFFFF'));
export const glow = () => scene(...[[22, MID, 0], [122, ROSE, 1], [224, PINK, 2]].map(([x, rim, i]) => (i ? box(x - i * 6, 40 - i * 6, 74 + i * 12, 104 + i * 12, 14, rim, 'opacity=".28"') : '') + card(x, 40, 74, { no: 12, rim })), glint(196, 22, 14, ROSE), glint(292, 10, 24), glint(210, 150, 18), glint(296, 140, 18));
export const again = () => scene(person(28, 56, 1.15, { ...B, happy: true }), person(176, 56, 1.15, { ...A, happy: true }), ...[0, 1, 2].map(i => heart(124 + i * 36, 34, 24, i === 2 ? PINK : MID)), glint(212, 10, 16));
export const same = () => scene(turn(-6, 110, 100, shirt(42, 36, 124, 12, '#FFFFFF', PINK)), turn(6, 210, 100, shirt(154, 36, 124, 12, '#FFFFFF', PINK)), heart(160, 28, 26), glint(28, 26, 22), glint(272, 26, 22), glint(150, 156, 18, MID));

// ---- 安心ガイドの、小さな絵 ----
const small = (...a) => svg(160, 100, box(0, 0, 160, 100, 12, PALE), ...a);
const cross = (x, y, r) => dot(x, y, r, PINK) + line(`M${x - r * 0.4} ${y - r * 0.4}l${r * 0.8} ${r * 0.8}m0 ${-r * 0.8}l${-r * 0.8} ${r * 0.8}`, '#FFFFFF', r * 0.24);
const lock = (x, y, k) => g(x, y, k, line('M8 16V9a8 8 0 0116 0v7', INK, 4), box(2, 15, 28, 22, 5, MID, `stroke="${INK}" stroke-width="2.6"`), dot(16, 24, 3, INK), line('M16 26v5', INK, 2.6));
export const safeName = () => small(card(34, 12, 54, { no: 12, rim: PINK }), pencil(108, 62, 1.3), glint(120, 12, 16), glint(12, 30, 14, MID));
export const safeQr = () => small(person(0, 32, 0.6, { ...B }), phone(60, 12, 40, g(12, 40, 1, qr(0, 0, 76))), person(100, 32, 0.6, { ...A }));
export const safeKeep = () => small(person(12, 26, 0.68, { ...B, happy: true }), turn(8, 110, 50, card(88, 16, 46, { no: 12, rim: PINK })), heart(84, 20, 16));
export const safeKid = () => small(person(18, 16, 0.78, { ...B, happy: true }), person(88, 46, 0.52, { ...A, happy: true }), heart(96, 22, 18));
export const safeFake = () => small(phone(38, 10, 42, g(26, 58, 1.5, lock(0, 0, 1))), cross(100, 50, 22));
export const safeHelp = () => small(box(38, 16, 84, 54, 16, '#FFFFFF', `stroke="${INK}" stroke-width="3"`), `<path d="M62 68l-4 18 20-18z" fill="#FFFFFF" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`, box(60, 64, 20, 5, 0, '#FFFFFF'), line('M80 28v18', PINK, 7), dot(80, 58, 4, PINK));
