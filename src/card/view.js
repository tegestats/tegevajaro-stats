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
const HEART = 'M50 72S30 59 30 45A11 11 0 0 1 50 39A11 11 0 0 1 70 45C70 59 50 72 50 72Z', PINK = '#E62E8B', LINE = '#111111';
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

const GOODS_SHOW = 6;   // カードに出す数。残りは友達のカードの下に全部出す
/** m：{ name, sample, title, oshi:{no,name,pos}|null（見せない）, sns, firstLine, statLine, style, goods:[], bio, hp } */
export function cardEl(m, { enter = false } = {}) {
  const el = h('article', { class: `cdc${m.sns ? ' cdc-sns' : m.hp ? ' cdc-hp' : ''}${enter && m.hp ? ' cdc-in' : ''}` },
    h('p', { class: 'cdc-k' }, 'テゲサポカード'),
    h('div', { class: 'cdc-top' },
      m.hp ? shirt({ no: m.hp.no, back: m.hp.back, hp: true }) : shirt(m.oshi || { no: null }),
      h('div', { class: 'cdc-main' },
        h('p', { class: 'cdc-name', 'data-noi18n': !m.sample }, m.name),
        h('p', { class: 'cdc-title' }, m.title),
        m.oshi && h('p', { class: 'cdc-oshi' }, m.hp && shirt(m.oshi, 'cd-mini'), h('span', { class: 'cdc-tag' }, '推し'), h('span', {}, m.oshi.name)))),
    m.statLine && h('div', { class: 'cdc-since' }, h('p', { class: 'cdc-first' }, m.firstLine), h('p', { class: 'cdc-stat' }, m.statLine)),
    (m.style || m.goods.length > 0) && h('ul', { class: 'cdc-chips' }, m.style && h('li', { class: 'cdc-style' }, m.style), m.goods.slice(0, GOODS_SHOW).map(g => h('li', {}, g)), m.goods.length > GOODS_SHOW && h('li', {}, `ほか${m.goods.length - GOODS_SHOW}点`)),
    m.bio && h('p', { class: 'cdc-bio', 'data-noi18n': '' }, m.bio));
  if (enter && m.hp) el.append(h('p', { class: 'cdc-enter', 'aria-hidden': 'true' }, `背番号${m.hp.no}、入場！`));
  return el;
}

/** ポスト用の画像（1200×675）。SNS用QR（qr: makeQr の答え）を入れるときは縦長（1200×1400）で、カードの下に大きく置く */
export async function cardImage(m, logoUrl, qr = null) {
  if (document.fonts?.ready) await document.fonts.ready;
  const W = 1200, H = qr ? 1400 : 675, FY = H - 81, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), F = getComputedStyle(document.body).fontFamily, hp = m.hp;
  const FG = hp ? '#FFFFFF' : '#3A3236', SUB = hp ? '#FFFFFF' : '#7A6E73', INK = hp ? '#FFFFFF' : '#E62E8B';
  const fit = (t, x, y, max, w, px, color, min = 20) => { do { g.font = `${w} ${px}px ${F}`; px -= 2; } while (g.measureText(t).width > max && px >= min); g.fillStyle = color; g.fillText(t, x, y, max); };
  g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, W, H);
  g.fillStyle = hp ? '#E62E8B' : '#FFF1F8'; g.beginPath(); g.roundRect(36, 36, W - 72, 530, 32); g.fill();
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
  draw(hp ? { ...hp, hp: true } : m.oshi || { no: null }, 70, 90, 300);
  g.textAlign = 'left'; const X = 420, R = W - 90 - X;
  fit('テゲサポカード', X, 110, R, 700, 26, INK);
  fit(m.name, X, 188, R, 800, 66, FG);
  fit(m.title, X, 240, R, 700, 34, INK);
  let ox = X; if (hp && m.oshi) { draw(m.oshi, X, 256, 56); ox += 68; }
  if (m.oshi) fit(`推し：${m.oshi.name}`, ox, 296, R - 68, 700, 30, FG);
  if (m.statLine) { fit(m.firstLine, X, 356, R, 600, 24, SUB); fit(m.statLine, X, 398, R, 800, 36, FG); }
  const chips = [m.style, ...m.goods].filter(Boolean); let x = 80, y = 424;
  for (const c of chips) {
    g.font = `700 22px ${F}`; const w = g.measureText(c).width + 36;
    if (x + w > W - 80) { x = 80; y += 50; } if (y > 474) break;
    g.fillStyle = '#FFFFFF'; g.beginPath(); g.roundRect(x, y, w, 40, 20); g.fill(); g.fillStyle = hp ? '#E62E8B' : '#3A3236'; g.fillText(c, x + 18, y + 28); x += w + 10;
  }
  if (m.bio) fit(m.bio, 80, 548, W - 160, 600, 28, FG);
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
