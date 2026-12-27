// テゲサポカードの見た目：画面のカード（DOM）と、ポスト用の画像（canvas）。文字はすべて文字として入れる（HTML にしない）
import { BODY, LINES, LINE_W, NUMS, NUM_H, NUM_W, NUM_C, NUM_MAX } from './shirtart.js';

const NS = 'http://www.w3.org/2000/svg';
export function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'on') for (const [n, f] of Object.entries(v)) e.addEventListener(n, f);
    else if (k === 'class') e.className = v;
    else if (k in e && typeof v !== 'string') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat(3).filter(x => x !== null && x !== undefined && x !== false && x !== ''));
  return e;
}
export function s(tag, attrs, ...kids) { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); e.append(...kids); return e; }

// 選手ページと同じ背番号入りシャツの絵（線のデータは tools/card_shirt.mjs で作る。実際のユニフォームのデザインではない）
export const GLINT = 'M50 0C54 34 66 46 100 50C66 54 54 66 50 100C46 66 34 54 0 50C34 46 46 34 50 0Z', HEART = 'M50 72S30 59 30 45A11 11 0 0 1 50 39A11 11 0 0 1 70 45C70 59 50 72 50 72Z';
const PINK = '#E62E8B', LINE = '#111111';
/** 背番号の置き方：数字ごとの形と横の位置、全体の倍率と左上。名前（back）を入れるときは、少し小さくして下げる */
export function numLayout(no, back = '') {
  let w = 0; const ds = [...String(no)].map(c => { const [d, a] = NUMS[c], x = w; w += a; return [d, x]; });
  const k = Math.min(1, NUM_MAX / w) * (back ? 0.74 : 1);
  return { ds, k, x: NUM_C[0] - w * k / 2, y: NUM_C[1] + (back ? 6 : 0) - NUM_H * k / 2 };
}
/** no 0＝箱推し（ハート）、null＝推しを見せない（無地）。box：見せる範囲（写真用の左半分・右半分） */
export function shirt({ no, back = '', hp = false }, cls = '', box = '0 0 100 100') {
  const svg = s('svg', { viewBox: box, class: 'cd-shirt ' + cls, 'aria-hidden': 'true' }), line = hp ? '#FFFFFF' : LINE;
  svg.append(s('path', { d: BODY, fill: hp ? PINK : '#FFFFFF' }), s('path', { d: LINES, fill: line, 'fill-rule': 'evenodd', stroke: line, 'stroke-width': LINE_W, 'stroke-linejoin': 'round' }));
  if (no === 0) svg.append(s('path', { d: HEART, fill: PINK }));
  else if (no) {
    const { ds, k, x, y } = numLayout(no, back), put = a => ds.map(([d, dx]) => s('path', { d, transform: `translate(${dx} 0)`, ...a }));
    svg.append(s('g', { class: 'cd-no' }, s('g', { transform: `translate(${x} ${y}) scale(${k})` },
      ...(hp ? [] : put({ fill: 'none', stroke: LINE, 'stroke-width': NUM_W, 'stroke-linejoin': 'round' })), ...put({ fill: '#FFFFFF' }))));
  }
  if (back) { const t = s('text', { x: 50, y: 38, 'text-anchor': 'middle', 'font-size': 8, 'font-weight': 700, fill: '#FFFFFF', ...([...back].length > 6 ? { textLength: 42, lengthAdjust: 'spacingAndGlyphs' } : {}) }); t.textContent = back; svg.append(t); }
  return svg;
}

// 上の大きなシャツは、自分の番号があるひなたプレーヤーだけ。ほかの人は、称号と名前を大きく出す（推しの背番号は、名前の下に小さく）
const STATS = [['p', '公式戦'], ['w', '勝利'], ['g', 'ゴール']];
// シャツのまわりの、きらきらとハート（場所と大きさは card.css の .cdc-s1〜7）
const glints = () => [1, 2, 3, 4, 5, 6, 7].map(i => s('svg', { viewBox: '0 0 100 100', class: `cdc-s cdc-s${i}`, 'aria-hidden': 'true' }, s('path', { d: i % 3 ? GLINT : HEART })));
/** m：{ name, sample, title, oshi:{no,name,pos}|null（見せない）, firstLine, stat:{from,p,w,g}|null, style, bio, hp } */
export function cardEl(m, { enter = false } = {}) {
  const len = [...m.name].reduce((n, c) => n + (c.charCodeAt(0) < 256 ? 0.6 : 1), 0), deco = c => h('span', { class: c, 'aria-hidden': 'true' });
  const title = h('p', { class: 'cdc-title' }, m.title), name = h('p', { class: 'cdc-name' + (len > 9 ? ' cdc-n3' : len > 6 ? ' cdc-n2' : ''), 'data-noi18n': !m.sample }, m.name);
  return h('article', { class: `cdc${m.hp ? ' cdc-hp' : ''}${enter && m.hp ? ' cdc-in' : ''}` }, h('div', { class: 'cdc-b' },
    [deco('cdc-ray'), deco('cdc-holo')],
    h('p', { class: 'cdc-k' }, 'テゲサポカード'),
    m.hp ? h('div', { class: 'cdc-hero' }, glints(), h('div', { class: 'cdc-shirt' }, shirt({ no: m.hp.no, back: m.hp.back, hp: true }))) : h('div', { class: 'cdc-hero cdc-me' }, glints(), title, name),
    m.hp && [title, name],
    m.oshi && h('p', { class: 'cdc-oshi' }, h('span', { class: 'cdc-tag' }, '推し'), shirt(m.oshi, 'cd-mini'), h('span', {}, m.oshi.name)),
    m.stat && h('div', { class: 'cdc-since' }, h('p', { class: 'cdc-first' }, m.firstLine), h('p', { class: 'cdc-from' }, m.stat.from),
      h('ul', { class: 'cdc-stat' }, STATS.map(([k, n]) => h('li', {}, h('b', { 'data-n': String(m.stat[k]), 'data-noi18n': '' }, String(m.stat[k])), h('span', {}, n))))),
    m.style && h('ul', { class: 'cdc-chips' }, h('li', { class: 'cdc-style' }, m.style)),
    m.bio && h('p', { class: 'cdc-bio', 'data-noi18n': '' }, m.bio),
    enter && m.hp && h('p', { class: 'cdc-enter', 'aria-hidden': 'true' }, `背番号${m.hp.no}、入場！`)), [deco('cdc-sheen'), deco('cdc-glare')]);
}

/** ポスト用の画像（1200×675）。QR は入れない（QR は会った人にだけ見せる） */
export async function cardImage(m, logoUrl) {
  if (document.fonts?.ready) await document.fonts.ready;
  const W = 1200, H = 675, FY = H - 81, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), F = getComputedStyle(document.body).fontFamily, hp = m.hp;
  const FG = hp ? '#FFFFFF' : '#3A3236', SUB = hp ? '#FFFFFF' : '#7A6E73', INK = hp ? '#FFFFFF' : '#E62E8B';
  const fit = (t, x, y, max, w, px, color, min = 20) => { do { g.font = `${w} ${px}px ${F}`; px -= 2; } while (g.measureText(t).width > max && px >= min); g.fillStyle = color; g.fillText(t, x, y, max); };
  g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, W, H);
  // 虹色に光る枠 → 中の面 → 光の筋 → うすい虹色
  const box = (x, y, w, h1, r) => { g.beginPath(); g.roundRect(x, y, w, h1, r); }, foil = (x0, y0, x1, y1, n) => { const f = g.createLinearGradient(x0, y0, x1, y1), C = ['#FF8CC6', '#C3B1FF', '#8FDCFF', '#B8F3E1', '#FFC4E1']; for (let i = 0; i <= n; i++) f.addColorStop(i / n, C[i % C.length]); return f; };
  const heart = (d, x, y, size, color) => { g.save(); g.translate(x - size / 2, y - size / 2); g.scale(size / 100, size / 100); g.fillStyle = color; g.fill(new Path2D(d)); g.restore(); };
  g.fillStyle = foil(24, 24, W - 24, 580, 10); box(24, 24, W - 48, 556, 44); g.fill();
  g.save(); box(38, 38, W - 76, 528, 32); g.clip(); g.fillStyle = hp ? PINK : '#FFFFFF'; g.fillRect(0, 0, W, 600);
  g.globalAlpha = hp ? 0.28 : 0.3; g.fillStyle = foil(0, 0, W, 600, 9); g.fillRect(0, 0, W, 600); g.globalAlpha = 1;
  const CX = hp ? 275 : m.stat ? 300 : W / 2, CY = 262, ray = g.createRadialGradient(CX, CY, 40, CX, CY, 620); ray.addColorStop(0, hp ? 'rgba(255,255,255,.42)' : 'rgba(230,46,139,.3)'); ray.addColorStop(1, hp ? 'rgba(255,255,255,0)' : 'rgba(230,46,139,0)'); g.fillStyle = ray;
  for (let i = 0; i < 20; i++) { const t = i * Math.PI / 10; g.beginPath(); g.moveTo(CX, CY); g.arc(CX, CY, 900, t, t + Math.PI / 20); g.fill(); }
  g.restore();
  const side = hp ? 195 : m.stat ? 225 : 400;   // きらきらを置く幅
  [[-1, 116, 44], [1, 98, 56], [1, hp ? 330 : 408, 34], [-0.94, hp ? 372 : 410, 30], [0.72, hp ? 190 : 62, 22]].forEach(([k, y, z], i) => heart(GLINT, CX + side * k, y, z, hp ? '#FFFFFF' : ['#E62E8B', '#C3B1FF', '#8FDCFF'][i % 3]));
  heart(HEART, CX - side, hp ? 250 : 214, 46, hp ? '#FFFFFF' : '#FF8CC6'); heart(HEART, CX + side, hp ? 226 : 206, 40, hp ? '#FFFFFF' : '#E62E8B');
  const draw = (o, x, y, size) => {
    g.save(); g.translate(x, y); g.scale(size / 100, size / 100);
    const line = o.hp ? '#FFFFFF' : LINE, lines = new Path2D(LINES); g.lineJoin = 'round';
    g.fillStyle = o.hp ? PINK : '#FFFFFF'; g.fill(new Path2D(BODY)); g.fillStyle = g.strokeStyle = line; g.lineWidth = LINE_W; g.fill(lines, 'evenodd'); g.stroke(lines);
    if (o.no === 0) { g.fillStyle = PINK; g.fill(new Path2D(HEART)); }
    else if (o.no) {
      const { ds, k, x: nx, y: ny } = numLayout(o.no, o.back), each = fn => ds.forEach(([d, dx]) => { g.save(); g.translate(dx, 0); fn(new Path2D(d)); g.restore(); });
      g.save(); g.translate(nx, ny); g.scale(k, k); g.lineWidth = NUM_W; if (!o.hp) each(p => g.stroke(p)); g.fillStyle = '#FFFFFF'; each(p => g.fill(p)); g.restore();
    }
    if (o.back) { g.textAlign = 'center'; g.font = `700 8px ${F}`; g.fillStyle = '#FFFFFF'; g.fillText(o.back, 50, 38, 42); }
    g.restore();
  };
  const mid = (t, x, y, max, w, px, color, min) => { g.textAlign = 'center'; fit(t, x, y, max, w, px, color, min); g.textAlign = 'left'; };
  // ひなたプレーヤー：左にシャツと称号、右に名前から下。ほかの人：左に称号・名前・推し、右に3つの数字（数字がなければ真ん中に1列）
  const up = hp || m.oshi ? 0 : 40, X = hp ? 540 : 580, R = hp ? 580 : 540, MX = hp || m.stat ? X + R / 2 : CX, NX = hp ? MX : CX, NW = hp ? R : m.stat ? 500 : 900, dy = m.stat ? 0 : 80, sy = hp ? 0 : -52;
  if (hp) {
    g.save(); g.shadowColor = 'rgba(150,20,90,.28)'; g.shadowBlur = 26; g.shadowOffsetY = 12; g.fillStyle = PINK; g.translate(CX - 185, 74); g.scale(3.7, 3.7); g.fill(new Path2D(BODY)); g.restore();
    draw({ ...hp, hp: true }, CX - 185, 74, 370);
  }
  // 称号のリボン
  const ry = hp ? 424 : 146 + up; g.font = `800 34px ${F}`; const rw = Math.min(430, g.measureText(m.title).width + 90), rx = CX - rw / 2;
  g.fillStyle = hp ? '#FFFFFF' : PINK; g.beginPath(); [[0, 0], [rw, 0], [rw - 18, 31], [rw, 62], [0, 62], [18, 31]].forEach(([x, y]) => g.lineTo(rx + x, ry + y)); g.closePath(); g.fill();
  mid(m.title, CX, ry + 43, rw - 60, 800, 34, hp ? PINK : '#FFFFFF');
  mid('テゲサポカード', NX, hp ? 86 + dy : 118 + up, R, 800, 24, INK); mid(m.name, NX, hp ? 172 + dy : 312 + up, NW, 800, hp ? 72 : 92, FG);
  if (m.oshi) {
    const oy = hp ? dy : 160; g.font = `800 32px ${F}`; const tw = Math.min(hp ? 400 : NW - 170, g.measureText(m.oshi.name).width), w = 84 + 10 + 60 + 8 + tw, x0 = NX - w / 2;   // 推し → シャツ → 名前
    draw(m.oshi, x0 + 94, 186 + oy, 60);
    g.fillStyle = hp ? '#FFFFFF' : PINK; box(x0, 196 + oy, 84, 40, 20); g.fill(); mid('推し', x0 + 42, 225 + oy, 70, 800, 24, hp ? PINK : '#FFFFFF'); fit(m.oshi.name, x0 + 162, 228 + oy, tw + 2, 800, 32, FG);
  }
  if (m.stat) {
    g.fillStyle = hp ? 'rgba(255,255,255,.16)' : 'rgba(255,255,255,.82)'; box(X, 254 + sy, R, 160, 26); g.fill();
    mid(`${m.firstLine}　${m.stat.from}`, MX, 290 + sy, R - 40, 700, 23, SUB);
    STATS.forEach(([k, n], i) => { const x = X + R * (i * 2 + 1) / 6; mid(String(m.stat[k]), x, 358 + sy, 170, 800, 66, INK); mid(n, x, 394 + sy, 170, 700, 24, FG); });
  }
  if (m.style) {
    g.font = `700 22px ${F}`; const w = Math.min(R, g.measureText(m.style).width + 36), y = hp ? 426 : m.stat ? 382 : 430;
    g.fillStyle = '#FFFFFF'; box(MX - w / 2, y, w, 38, 19); g.fill(); mid(m.style, MX, y + 27, w - 24, 700, 22, hp ? PINK : '#3A3236', 14);
  }
  if (m.bio) mid(m.bio, W / 2, 545, W - 170, 700, 30, FG);
  try { const im = new Image(); im.src = logoUrl; await im.decode(); g.drawImage(im, 60, FY, 240, 54); } catch { /* ロゴがなくても作る */ }
  g.textAlign = 'right'; g.fillStyle = '#7A6E73'; g.font = `700 22px ${F}`; g.fillText('テゲバのスタッツ（非公式サポーターサイト）', W - 60, FY + 36);
  return new Promise((ok, ng) => cv.toBlob(b => (b ? ok(new File([b], 'tegesapo-card.png', { type: 'image/png' })) : ng(new Error('png'))), 'image/png'));
}
