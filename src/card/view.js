// テゲサポカードの見た目：画面のカード（DOM）と、ポスト用の画像（canvas）。文字はすべて文字として入れる（HTML にしない）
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

// 無地のシャツ（このサイト用の絵。実際のユニフォームのデザインではない）
const SHIRT = 'M35 10L18 17L4 37L18 48L25 41V92H75V41L82 48L96 37L82 17L65 10C60 19 40 19 35 10Z';
const SOFT = { GK: '#FFF6DC', DF: '#EAF3FB', MF: '#E8F6F0', FW: '#FFF1F8' }, LINE = { GK: '#F5C451', DF: '#6FA8DC', MF: '#6CC0A0', FW: '#E62E8B' };
const HEART = 'M50 78S28 64 28 48A12 12 0 0 1 50 41A12 12 0 0 1 72 48C72 64 50 78 50 78Z';
/** no 0＝箱推し（ハート）、null＝推しを見せない（無地）。box：見せる範囲（写真用の左半分・右半分） */
export function shirt({ no, back = '', pos = '', hp = false }, cls = '', box = '0 0 100 100') {
  const w = String(no).length, svg = s('svg', { viewBox: box, class: 'cd-shirt ' + cls, 'aria-hidden': 'true' });
  svg.append(s('path', { d: SHIRT, fill: hp ? '#E62E8B' : SOFT[pos] || '#FFFFFF', stroke: hp ? '#FFFFFF' : LINE[pos] || '#E62E8B', 'stroke-width': hp ? 3 : 2.4, 'stroke-linejoin': 'round' }));
  if (no === 0) svg.append(s('path', { d: HEART, fill: '#E62E8B' }));
  else if (no) {
    const g = s('g', { class: 'cd-no' });
    const t = s('text', { x: 50, y: back ? 76 : 70, 'text-anchor': 'middle', 'font-size': w > 2 ? 23 : 36, 'font-weight': 800, fill: hp ? '#FFFFFF' : '#3A3236' }); t.textContent = no; g.append(t);
    svg.append(g);
  }
  if (back) { const t = s('text', { x: 50, y: 40, 'text-anchor': 'middle', 'font-size': 9, 'font-weight': 700, fill: '#FFFFFF', ...([...back].length > 6 ? { textLength: 46, lengthAdjust: 'spacingAndGlyphs' } : {}) }); t.textContent = back; svg.append(t); }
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
    const p = new Path2D(SHIRT); g.lineJoin = 'round'; g.lineWidth = o.hp ? 3 : 2.4;
    g.fillStyle = o.hp ? '#E62E8B' : SOFT[o.pos] || '#FFFFFF'; g.fill(p); g.strokeStyle = o.hp ? '#FFFFFF' : LINE[o.pos] || '#E62E8B'; g.stroke(p);
    g.textAlign = 'center';
    if (o.no === 0) { g.fillStyle = '#E62E8B'; g.fill(new Path2D(HEART)); }
    else if (o.no) { g.fillStyle = o.hp ? '#FFFFFF' : '#3A3236'; g.font = `800 ${String(o.no).length > 2 ? 23 : 36}px ${F}`; g.fillText(String(o.no), 50, o.back ? 76 : 70); }
    if (o.back) { g.font = `700 9px ${F}`; g.fillStyle = '#FFFFFF'; g.fillText(o.back, 50, 40, 46); }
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
