// テゲサポカードのシャツの絵を作る：選手ページの背番号入りシャツ（tools/jersey_numbers.py の小さい表示用）と同じ絵を、線のデータ（SVG の道すじ）にする。
// 画像のままだと大きく出したときにぼやけるので、元の線画の輪郭と、数字の書体（Oswald Bold）の形をそのまま取り出す。
// 使い方：node tools/card_shirt.mjs  → src/card/shirtart.js（元の絵を変えたときだけ）
import fs from 'node:fs';
import sharp from 'sharp';
import ot from '@shuding/opentype.js';

const { data, info } = await sharp('tools/assets/jersey-base.png')
  .flatten({ background: '#fff' })
  .greyscale()
  .raw()
  .toBuffer({ resolveWithObject: true });
const W = info.width,
  H = info.height,
  C = info.channels,
  THICK = 5; // THICK：jersey_numbers.py の thicken=11 と同じ太らせ方（片側5px）
const at = (x, y) =>
  x < 0 || y < 0 || x >= W || y >= H || (x >= 490 && x <= 765 && y >= 485 && y <= 735) ? 255 : data[(y * W + x) * C]; // 元の絵の「10」は消す
// 輪郭をたどる（明るさ128の境目。マスの辺の上の点をつなぐ）
const next = new Map(),
  key = p => p[2],
  T = 128,
  mid = (a, b) => (T - a) / (b - a);
for (let y = -1; y < H; y++)
  for (let x = -1; x < W; x++) {
    const a = at(x, y),
      b = at(x + 1, y),
      c = at(x + 1, y + 1),
      d = at(x, y + 1),
      k = (a < T) | ((b < T) << 1) | ((c < T) << 2) | ((d < T) << 3);
    if (!k || k === 15) continue;
    const t = [x + mid(a, b), y, `h${x},${y}`],
      r = [x + 1, y + mid(b, c), `v${x + 1},${y}`],
      u = [x + mid(d, c), y + 1, `h${x},${y + 1}`],
      l = [x, y + mid(a, d), `v${x},${y}`];
    for (const [p, q] of {
      1: [[l, t]],
      2: [[t, r]],
      3: [[l, r]],
      4: [[r, u]],
      5: [
        [l, t],
        [r, u],
      ],
      6: [[t, u]],
      7: [[l, u]],
      8: [[u, l]],
      9: [[u, t]],
      10: [
        [t, r],
        [u, l],
      ],
      11: [[u, r]],
      12: [[r, l]],
      13: [[r, t]],
      14: [[t, l]],
    }[k])
      next.set(key(p), [p, q]);
  }
const loops = [];
while (next.size) {
  const [k0] = next.keys();
  const l = [];
  let k = k0;
  while (next.has(k)) {
    const [p, q] = next.get(k);
    next.delete(k);
    l.push(p);
    k = key(q);
  }
  loops.push(l);
}
const area = l =>
  Math.abs(
    l.reduce((s, p, i) => {
      const q = l[(i + 1) % l.length];
      return s + p[0] * q[1] - q[0] * p[1];
    }, 0) / 2,
  );
const big = loops.filter(l => area(l) > 200).sort((a, b) => area(b) - area(a));
// 点をへらす（ずれは 0.5px まで）
const rdp = l => {
  if (l.length < 3) return l;
  const [a, b] = [l[0], l.at(-1)],
    dx = b[0] - a[0],
    dy = b[1] - a[1],
    n = Math.hypot(dx, dy);
  let m = 0,
    at = 0;
  l.forEach((p, i) => {
    const d = n ? Math.abs(dy * (p[0] - a[0]) - dx * (p[1] - a[1])) / n : Math.hypot(p[0] - a[0], p[1] - a[1]);
    if (d > m) {
      m = d;
      at = i;
    }
  });
  return m > 0.5 ? [...rdp(l.slice(0, at + 1)).slice(0, -1), ...rdp(l.slice(at))] : [a, b];
};
const xs = big[0].map(p => p[0]),
  ys = big[0].map(p => p[1]),
  x0 = Math.min(...xs) - THICK,
  x1 = Math.max(...xs) + THICK,
  y0 = Math.min(...ys) - THICK,
  y1 = Math.max(...ys) + THICK;
const size = Math.max(x1 - x0, y1 - y0) + 40,
  ox = (size - (x1 - x0)) / 2 - x0,
  oy = (size - (y1 - y0)) / 2 - y0,
  u = 100 / size,
  f = v => +v.toFixed(2);
const path = l => {
  const h = Math.floor(l.length / 2);
  const p = [...rdp(l.slice(0, h + 1)).slice(0, -1), ...rdp([...l.slice(h), l[0]]).slice(0, -1)];
  return 'M' + p.map(q => `${f((q[0] + ox) * u)} ${f((q[1] + oy) * u)}`).join('L') + 'Z';
};
// 数字：高さ330px（jersey_numbers.py の SMALL と同じ）。左上を 0,0 にそろえる
const b = fs.readFileSync('tools/assets/oswald-700.woff'),
  font = ot.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)),
  y9 = font
    .getPath('0', 0, 0, 1000)
    .commands.flatMap(c => [c.y, c.y1, c.y2])
    .filter(v => v !== undefined),
  h0 = { y1: Math.min(...y9), y2: Math.max(...y9) },
  fs1 = (1000 * 330 * u) / (h0.y2 - h0.y1);
const nums = [...'0123456789'].map(n => {
  const g = font.charToGlyph(n);
  return [g.getPath(0, (-h0.y1 * fs1) / 1000, fs1).toPathData(2), f((g.advanceWidth * fs1) / font.unitsPerEm)];
});
fs.writeFileSync(
  'src/card/shirtart.js',
  `// 自動で作ったファイル（node tools/card_shirt.mjs）。手で直さない。100×100 の中の絵
// BODY：シャツの形／LINES：線（LINE_W の太さでふちどりして太らせる）／NUMS：数字の形と幅（高さ NUM_H・ふちの太さ NUM_W・真ん中 NUM_C・幅の上限 NUM_MAX）
export const BODY = '${path(big[0])}';
export const LINES = '${big.map(path).join('')}';
export const LINE_W = ${f(THICK * 2 * u)}, NUM_H = ${f(330 * u)}, NUM_W = ${f(32 * u)}, NUM_MAX = ${f(478 * u)}, NUM_C = [${f((627 + ox) * u)}, ${f((615 + oy) * u)}];
export const NUMS = ${JSON.stringify(nums)};
`,
);
console.log(big.length, 'loops', fs.statSync('src/card/shirtart.js').size, 'bytes');
