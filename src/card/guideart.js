// 遊び方のイラスト（オリジナルの絵。文字は入れない：英語でもそのまま使えるように）。どれも SVG の文字列で返す
// 人は顔だけを出す（体やユニフォームは付けない。2026-12-30 に本人が決めた）。シャツの絵（shirtart.js）は、カードの中と背番号の説明だけに使う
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
/** 顔の画像（src/card/faces/。本人が用意したオリジナルの絵）。画像の場所は faces.js から受け取る（ここで読みこむと、テストで動かせないため）。[幅, 高さ] は画像の大きさ */
export const FACE_SIZE = { aSoft: [282, 266], aSmile: [283, 267], aWow: [279, 267], bSoft: [292, 256], bSmile: [294, 256], cSmile: [286, 273] };
let urls = {};
export const useFaces = u => { urls = u; };
/** 顔。cx・cy：真ん中、w：幅 */
const face = (id, cx, cy, w) => { const [a, b] = FACE_SIZE[id], hh = (w * b) / a; return `<image href="${urls[id] || ''}" x="${(cx - w / 2).toFixed(1)}" y="${(cy - hh / 2).toFixed(1)}" width="${w}" height="${hh.toFixed(1)}"/>`; };
/** つながっているしるし（矢印は使わない） */
const dots = (x, y) => [-9, 0, 9].map((d) => dot(x + d, y, 3, PINK)).join('');
const scene = (...a) => svg(320, 190, box(0, 0, 320, 190, 16, PALE), ...a);

// ---- 3つのステップの小さな絵（カードの画面と、遊び方の上に出す） ----
const pencil = (x, y, k) => g(x, y, k, turn(40, 0, 0, box(-5, -34, 10, 8, 3, MID), box(-5, -27, 10, 30, 0, PINK), `<path d="M-5 3h10L0 14z" fill="${SKIN}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>`));
export const stepMake = () => svg(100, 80, card(28, 6, 48, { no: 12 }), pencil(80, 56, 1));
export const stepSwap = () => svg(100, 80, turn(-8, 26, 42, phone(10, 12, 32, g(16, 50, 1, qr(0, 0, 68)))), turn(8, 74, 42, phone(58, 12, 32, g(20, 40, 0.6, card(0, 0, 100, { no: 4 })))), heart(50, 16, 14));
export const stepKeep = () => svg(100, 80, turn(-14, 50, 80, card(14, 14, 36, { no: 3, rim: ROSE })), turn(12, 50, 80, card(50, 14, 36, { no: 4, rim: LILAC })), card(31, 8, 38, { no: 12, rim: PINK }), glint(80, 2, 14), glint(6, 6, 11));

// ---- 遊び方のページの絵 ----
export const make = () => scene(face('aSmile', 78, 98, 116), card(168, 16, 112, { no: 12 }), pencil(284, 118, 1.7), glint(148, 22, 20), glint(140, 120, 14, MID));
export const show = () => scene(phone(56, 14, 84, g(12, 20, 0.76, card(0, 0, 100, { no: 12 }))), tap(104, 84, 0.95), phone(186, 14, 84, g(10, 40, 1, qr(0, 0, 80)), box(26, 140, 48, 10, 5, MID)), dots(163, 100));
export const read = () => scene(face('bSoft', 43, 108, 82), phone(86, 48, 62, g(12, 40, 1, qr(0, 0, 76))), face('aSoft', 277, 108, 80), phone(172, 48, 62, g(14, 42, 1, qr(0, 0, 72)), line('M4 60V32H32M68 32H96V60M96 98v28H68M32 126H4V98', PINK, 6)), dots(160, 90));
export const open = () => scene(turn(-6, 92, 100, card(44, 24, 98, { back: true })), tap(122, 134, 0.8), turn(5, 236, 100, card(188, 24, 98, { no: 4, rim: PINK })), glint(164, 20, 22), glint(292, 30, 18), glint(168, 140, 16, MID), heart(290, 160, 16));
export const both = () => scene(face('bSmile', 58, 110, 102), face('aSmile', 262, 110, 100), turn(-8, 134, 110, card(112, 72, 46, { no: 12 })), turn(8, 186, 110, card(162, 72, 46, { no: 4 })), heart(160, 34, 26), glint(120, 16, 16), glint(186, 14, 16));
export const book = () => scene(box(46, 18, 228, 154, 12, '#FFFFFF', `stroke="${MID}" stroke-width="3"`), box(62, 30, 70, 8, 4, PINK), ...[[62, 5, MID], [116, 10, ROSE], [170, 9, LILAC], [224, 24, MID]].map(([x, no, rim]) => card(x, 46, 40, { no, rim })), box(62, 112, 54, 8, 4, PINK), ...[[62, 15, LILAC], [116, 6, MID]].map(([x, no, rim]) => g(0, 0, 1, card(x, 126, 28, { no, rim }))), turn(12, 250, 140, line('M236 132a13 13 0 1026 0a13 13 0 10-26 0M259 142l12 12', PINK, 5)));
const DEEP = [['#FEF6FA', '#FFFFFF', '#F9BAD7'], ['#FBDFEC', '#FCE3EF', PINK], ['#F7C1DB', '#F5A0CA', '#FFFFFF'], [PINK, PINK, '#FFFFFF']];
export const numbers = () => scene(...DEEP.map(([t, b, n], i) => box(14 + i * 74, 52, 68, 86, 12, t, i ? '' : `stroke="${MID}" stroke-width="2"`) + shirt(18 + i * 74, 62, 60, 12, b, n)), ...[1, 2, 3, 5].map((n, i) => Array.from({ length: n }, (_, j) => dot(48 + i * 74 + (j - (n - 1) / 2) * 12, 34, 4.5, PINK)).join('')), glint(284, 58, 14, '#FFFFFF'));
export const glow = () => scene(...[[22, MID, MID, 0], [122, '#FFD91A', '#FFE94A', 1], [224, PINK, '#7FD6F7', 2]].map(([x, rim, light, i]) => (i ? box(x - i * 6, 40 - i * 6, 74 + i * 12, 104 + i * 12, 14, light, 'opacity=".5"') : '') + card(x, 40, 74, { no: 12, rim })), glint(196, 22, 14, '#FFC800'), glint(292, 10, 24), glint(210, 150, 18, '#4FC0EE'), glint(296, 140, 18, '#FFC800'));
export const again = () => scene(face('bSmile', 92, 118, 116), face('aWow', 228, 118, 112), ...[0, 1, 2].map(i => heart(124 + i * 36, 34, 24, i === 2 ? PINK : MID)), glint(212, 10, 16));
export const same = () => scene(turn(-6, 110, 100, shirt(42, 36, 124, 12, '#FFFFFF', PINK)), turn(6, 210, 100, shirt(154, 36, 124, 12, '#FFFFFF', PINK)), heart(160, 28, 26), glint(28, 26, 22), glint(272, 26, 22), glint(150, 156, 18, MID));

// ---- 安心ガイドの、小さな絵 ----
const small = (...a) => svg(160, 100, box(0, 0, 160, 100, 12, PALE), ...a);
const cross = (x, y, r) => dot(x, y, r, PINK) + line(`M${x - r * 0.4} ${y - r * 0.4}l${r * 0.8} ${r * 0.8}m0 ${-r * 0.8}l${-r * 0.8} ${r * 0.8}`, '#FFFFFF', r * 0.24);
const lock = (x, y, k) => g(x, y, k, line('M8 16V9a8 8 0 0116 0v7', INK, 4), box(2, 15, 28, 22, 5, MID, `stroke="${INK}" stroke-width="2.6"`), dot(16, 24, 3, INK), line('M16 26v5', INK, 2.6));
export const safeName = () => small(card(34, 12, 54, { no: 12, rim: PINK }), pencil(108, 62, 1.3), glint(120, 12, 16), glint(12, 30, 14, MID));
export const safeQr = () => small(face('bSoft', 30, 52, 52), phone(60, 12, 40, g(12, 40, 1, qr(0, 0, 76))), face('aSoft', 130, 52, 51));
export const safeKeep = () => small(face('bSmile', 44, 54, 68), turn(8, 110, 50, card(88, 16, 46, { no: 12, rim: PINK })), heart(84, 20, 16));
export const safeKid = () => small(face('bSmile', 50, 50, 76), face('cSmile', 119, 60, 56), heart(100, 20, 14));
export const safeFake = () => small(phone(38, 10, 42, g(26, 58, 1.5, lock(0, 0, 1))), cross(100, 50, 22));
export const safeHelp = () => small(`<path d="M54 16h52a16 16 0 0116 16v22a16 16 0 01-16 16H78L58 86l4-16h-8a16 16 0 01-16-16V32a16 16 0 0116-16z" fill="#FFFFFF" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`, line('M80 28v18', PINK, 7), dot(80, 58, 4, PINK));   // 吹き出しは、しっぽまで1本の線で描く（重ねると、つなぎ目に細い線が残る）
