// サインを、ターミナルに点字の点で描く（通報の確認用。ファイルに残さない）
import { readPen, PEN_W, PEN_H } from '../src/lib/cardpen.js';
const DOT = [
  [0x01, 0x08],
  [0x02, 0x10],
  [0x04, 0x20],
  [0x40, 0x80],
];
/** pen：カードの sign。1マスが横2点・縦4点。読めなければ '' */
export function penText(pen, k = 1) {
  const lines = readPen(pen);
  if (!lines) return '';
  const w = Math.ceil((PEN_W * k) / 2),
    rows = Array.from({ length: Math.ceil((PEN_H * k) / 4) }, () => new Uint8Array(w));
  const dot = (x, y) => {
    const a = Math.round(x * k),
      b = Math.round(y * k);
    if (rows[b >> 2]?.[a >> 1] !== undefined) rows[b >> 2][a >> 1] |= DOT[b & 3][a & 1];
  };
  for (const l of lines)
    for (const [i, [x, y]] of l.entries()) {
      const [px, py] = l[i - 1] || [x, y],
        n = Math.max(1, Math.ceil(Math.hypot(x - px, y - py) * k * 2));
      for (let j = 0; j <= n; j++) dot(px + ((x - px) * j) / n, py + ((y - py) * j) / n);
    }
  return rows
    .map(r => String.fromCharCode(...[...r].map(b => 0x2800 + b)).replace(/\u2800+$/, ''))
    .join('\n')
    .replace(/^\n+|\n+$/g, '');
}
