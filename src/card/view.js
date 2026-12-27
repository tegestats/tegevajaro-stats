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

// 真ん中の大きなシャツは「自分」。推しの背番号を大きく出すと、自分がその選手のように見えるので、推しは名前の横に小さく出す
const ME = { no: 0 };
const STATS = [['p', '公式戦'], ['w', '勝利'], ['g', 'ゴール']];
const GOODS_SHOW = 6;   // カードに出す数。残りは友達のカードの下に全部出す
// シャツのまわりの、きらきらとハート（場所と大きさは card.css の .cdc-s1〜7）
const glints = () => [1, 2, 3, 4, 5, 6, 7].map(i => s('svg', { viewBox: '0 0 100 100', class: `cdc-s cdc-s${i}`, 'aria-hidden': 'true' }, s('path', { d: i % 3 ? GLINT : HEART })));
/** m：{ name, sample, title, oshi:{no,name,pos}|null（見せない）, sns, firstLine, stat:{from,p,w,g}|null, style, goods:[], bio, hp } */
export function cardEl(m, { enter = false } = {}) {
  const len = [...m.name].reduce((n, c) => n + (c.charCodeAt(0) < 256 ? 0.6 : 1), 0), deco = c => h('span', { class: c, 'aria-hidden': 'true' });
  return h('article', { class: `cdc${m.sns ? ' cdc-sns' : m.hp ? ' cdc-hp' : ''}${enter && m.hp ? ' cdc-in' : ''}` }, h('div', { class: 'cdc-b' },
    !m.sns && [deco('cdc-ray'), deco('cdc-holo')],
    h('p', { class: 'cdc-k' }, 'テゲサポカード'),
    h('div', { class: 'cdc-hero' }, !m.sns && glints(), h('div', { class: 'cdc-shirt' }, m.hp ? shirt({ no: m.hp.no, back: m.hp.back, hp: true }) : shirt(ME))),
    h('p', { class: 'cdc-title' }, m.title),
    h('p', { class: 'cdc-name' + (len > 9 ? ' cdc-n3' : len > 6 ? ' cdc-n2' : ''), 'data-noi18n': !m.sample }, m.name),
    m.oshi && h('p', { class: 'cdc-oshi' }, shirt(m.oshi, 'cd-mini'), h('span', { class: 'cdc-tag' }, '推し'), h('span', {}, m.oshi.name)),
    m.stat && h('div', { class: 'cdc-since' }, h('p', { class: 'cdc-first' }, m.firstLine), h('p', { class: 'cdc-from' }, m.stat.from),
      h('ul', { class: 'cdc-stat' }, STATS.map(([k, n]) => h('li', {}, h('b', { 'data-n': String(m.stat[k]), 'data-noi18n': '' }, String(m.stat[k])), h('span', {}, n))))),
    (m.style || m.goods.length > 0) && h('ul', { class: 'cdc-chips' }, m.style && h('li', { class: 'cdc-style' }, m.style), m.goods.slice(0, GOODS_SHOW).map(g => h('li', {}, g)), m.goods.length > GOODS_SHOW && h('li', {}, `ほか${m.goods.length - GOODS_SHOW}点`)),
    m.bio && h('p', { class: 'cdc-bio', 'data-noi18n': '' }, m.bio),
    enter && m.hp && h('p', { class: 'cdc-enter', 'aria-hidden': 'true' }, `背番号${m.hp.no}、入場！`)), !m.sns && [deco('cdc-sheen'), deco('cdc-glare')]);
}

/** ポスト用の画像（1200×675）。SNS用QR（qr: makeQr の答え）を入れるときは縦長（1200×1400）で、カードの下に大きく置く */
export async function cardImage(m, logoUrl, qr = null) {
  if (document.fonts?.ready) await document.fonts.ready;
  const W = 1200, H = qr ? 1400 : 675, FY = H - 81, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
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
  const CX = 275, CY = 262, ray = g.createRadialGradient(CX, CY, 40, CX, CY, 620); ray.addColorStop(0, hp ? 'rgba(255,255,255,.42)' : 'rgba(230,46,139,.3)'); ray.addColorStop(1, hp ? 'rgba(255,255,255,0)' : 'rgba(230,46,139,0)'); g.fillStyle = ray;
  for (let i = 0; i < 20; i++) { const t = i * Math.PI / 10; g.beginPath(); g.moveTo(CX, CY); g.arc(CX, CY, 900, t, t + Math.PI / 20); g.fill(); }
  g.restore();
  [[84, 120, 44], [462, 96, 56], [470, 330, 34], [92, 372, 30], [430, 190, 22]].forEach(([x, y, z], i) => heart(GLINT, x, y, z, hp ? '#FFFFFF' : ['#E62E8B', '#C3B1FF', '#8FDCFF'][i % 3]));
  heart(HEART, 78, 250, 46, hp ? '#FFFFFF' : '#FF8CC6'); heart(HEART, 476, 226, 40, hp ? '#FFFFFF' : '#E62E8B');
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
  g.save(); g.shadowColor = 'rgba(150,20,90,.28)'; g.shadowBlur = 26; g.shadowOffsetY = 12; g.fillStyle = hp ? PINK : '#FFFFFF'; g.translate(CX - 185, 74); g.scale(3.7, 3.7); g.fill(new Path2D(BODY)); g.restore();
  draw(hp ? { ...hp, hp: true } : ME, CX - 185, 74, 370);
  // 称号のリボン
  const mid = (t, x, y, max, w, px, color, min) => { g.textAlign = 'center'; fit(t, x, y, max, w, px, color, min); g.textAlign = 'left'; };
  g.font = `800 34px ${F}`; const rw = Math.min(430, g.measureText(m.title).width + 90), rx = CX - rw / 2;
  g.fillStyle = hp ? '#FFFFFF' : PINK; g.beginPath(); [[0, 0], [rw, 0], [rw - 18, 31], [rw, 62], [0, 62], [18, 31]].forEach(([x, y]) => g.lineTo(rx + x, 424 + y)); g.closePath(); g.fill();
  mid(m.title, CX, 467, rw - 60, 800, 34, hp ? PINK : '#FFFFFF');
  const X = 540, R = 580, MX = X + R / 2, dy = m.stat ? 0 : 80;
  mid('テゲサポカード', MX, 86 + dy, R, 800, 24, INK); mid(m.name, MX, 172 + dy, R, 800, 72, FG);
  if (m.oshi) {
    g.font = `800 32px ${F}`; const tw = Math.min(400, g.measureText(m.oshi.name).width), w = 84 + 14 + tw, x0 = MX - w / 2 + 32;
    draw(m.oshi, x0 - 68, 186 + dy, 60);
    g.fillStyle = hp ? '#FFFFFF' : PINK; box(x0, 196 + dy, 84, 40, 20); g.fill(); mid('推し', x0 + 42, 225 + dy, 70, 800, 24, hp ? PINK : '#FFFFFF'); fit(m.oshi.name, x0 + 98, 228 + dy, 400, 800, 32, FG);
  }
  if (m.stat) {
    g.fillStyle = hp ? 'rgba(255,255,255,.16)' : 'rgba(255,255,255,.82)'; box(X, 254, R, 160, 26); g.fill();
    mid(`${m.firstLine}　${m.stat.from}`, MX, 290, R - 40, 700, 23, SUB);
    STATS.forEach(([k, n], i) => { const x = X + R * (i * 2 + 1) / 6; mid(String(m.stat[k]), x, 358, 170, 800, 66, INK); mid(n, x, 394, 170, 700, 24, FG); });
  }
  const rows = [[]]; let used = 0; g.font = `700 22px ${F}`;
  for (const c of [m.style, ...m.goods].filter(Boolean)) { const w = Math.min(R, g.measureText(c).width + 36); if (used + w > R) { if (rows.length === 2) break; rows.push([]); used = 0; } rows.at(-1).push([c, w]); used += w + 10; }
  rows.forEach((l, i) => { let x = MX - (l.reduce((n, c) => n + c[1] + 10, -10)) / 2; for (const [c, w] of l) { g.fillStyle = '#FFFFFF'; box(x, 426 + i * 44, w, 38, 19); g.fill(); mid(c, x + w / 2, 453 + i * 44, w - 24, 700, 22, hp ? PINK : '#3A3236', 14); x += w + 10; } });
  if (m.bio) mid(m.bio, W / 2, 545, W - 170, 700, 30, FG);
  if (qr) {   // 1マスを整数の大きさにして、にじませない
    const px = Math.floor(640 / (qr.n + 8)), w = px * (qr.n + 8), qx = 60, qy = 600 + Math.floor((680 - w) / 2);
    g.save(); g.translate(qx, qy); g.scale(px, px); g.fillStyle = '#000000'; g.fill(new Path2D(qr.d)); g.restore();
    const tx = qx + w + 20, tw = W - 60 - tx;
    fit('SNS用QR', tx, 860, tw, 800, 54, '#E62E8B'); fit('カメラで読むと、', tx, 930, tw, 700, 32, '#3A3236'); fit('友達のカードに登録できます', tx, 976, tw, 700, 32, '#3A3236'); fit('会えたら、交換用QRでもう一度！', tx, 1040, tw, 600, 28, '#7A6E73');
  }
  try { const im = new Image(); im.src = logoUrl; await im.decode(); g.drawImage(im, 60, FY, 240, 54); } catch { /* ロゴがなくても作る */ }
  g.textAlign = 'right'; g.fillStyle = '#7A6E73'; g.font = `700 22px ${F}`; g.fillText('テゲバのスタッツ（非公式サポーターサイト）', W - 60, FY + 36);
  return new Promise((ok, ng) => cv.toBlob(b => (b ? ok(new File([b], 'tegesapo-card.png', { type: 'image/png' })) : ng(new Error('png'))), 'image/png'));
}
