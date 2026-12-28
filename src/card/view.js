// テゲサポカードの見た目：画面のカード（DOM）と、ポスト用の画像（canvas）。文字はすべて文字として入れる（HTML にしない）
import { snsName } from '../lib/cardtext.js';
import { readPen, penPaths, PEN_W, PEN_H } from '../lib/cardpen.js';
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

// ---- トレカの形（63.5×89mm）に収める ----
// カードの中の大きさは、すべて .cdc-b の文字の大きさ（カードの幅と --z で決まる）に合わせて動く。入りきらないときだけ --z を下げる
const fit = el => {
  const c = el.querySelector('.cdc-c'); if (!c?.clientHeight) return;
  for (let z = 1; z >= 0.56; z -= 0.04) { el.style.setProperty('--z', z.toFixed(2)); if (c.scrollHeight <= c.clientHeight + 1) break; }
};
let sized = null;
const watchSize = () => {
  const all = () => document.querySelectorAll('.cdc').forEach(fit);
  addEventListener('resize', all); document.fonts?.ready.then(all);   // 日本語と英語を切りかえたときも、i18n.js が resize を出す
  return new ResizeObserver(l => l.forEach(x => fit(x.target)));
};
/** 画面に出たとき・大きさが変わったときに、中身を収め直すようにする */
export const fitCard = el => { (sized ??= watchSize()).observe(el); return el; };

// 上の大きなシャツは、自分の番号があるひなたプレーヤーだけ。ほかの人は、称号と名前を大きく出す（推しの背番号は、名前の下に小さく）
const STATS = [['p', '公式戦'], ['w', '勝利'], ['g', 'ゴール']];
// シャツのまわりの、きらきらとハート（場所と大きさは card.css の .cdc-s1〜7）
const glints = () => [1, 2, 3, 4, 5, 6, 7].map(i => s('svg', { viewBox: '0 0 100 100', class: `cdc-s cdc-s${i}`, 'aria-hidden': 'true' }, s('path', { d: i % 3 ? GLINT : HEART })));
// X・Instagram のアイコン（src/components/LinkItem.astro と同じ絵。ロゴは各サービスの決まりどおり黒1色で、色を付けない）
const SNS_ART = {
  x: () => [s('path', { fill: 'currentColor', d: 'M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z' })],
  ig: () => [s('g', { fill: 'none', stroke: 'currentColor', 'stroke-width': '2.2' }, s('rect', { x: 2.1, y: 2.1, width: 19.8, height: 19.8, rx: 5.8 }), s('circle', { cx: 12, cy: 12, r: 4.9 }), s('circle', { cx: 18.2, cy: 5.8, r: 1.4, fill: 'currentColor', stroke: 'none' }))],
};
/** アカウントのアイコン。リンクを押したときは、カードの動き（タップ）を起こさない */
const snsEl = ({ k, id, href }) => {
  const label = `${snsName(k)} @${id}`, art = s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, ...SNS_ART[k]());
  return href ? h('a', { class: 'cdc-sns', href, target: '_blank', rel: 'noopener noreferrer', 'aria-label': label, title: label, 'data-noi18n': '', on: { click: e => e.stopPropagation() } }, art)
    : h('span', { class: 'cdc-sns', role: 'img', 'aria-label': label, 'data-noi18n': '' }, art);
};
/** 手書きのサイン（黒いペン。ピンクの面では白） */
export const signEl = sign => { const l = readPen(sign); return l && s('svg', { viewBox: `0 0 ${PEN_W} ${PEN_H}`, class: 'cdc-sign', role: 'img', 'aria-label': 'サイン' }, ...penPaths(l).map(d => s('path', { d, pathLength: 1 }))); };
/** m：{ name, sample, title, oshi:{no,name,pos}|null（見せない）, firstLine, stat:{from,p,w,g}|null, style, own（style が自分の言葉）, sign, bio, acc:[{k:'x'|'ig',id,href}]（href があるときだけリンクになる）, hp, swaps（交換した枚数。自分のカードだけ）, quiz:{right,title}|null（クイズの結果。自分のカードだけ） } */
export function cardEl(m, { enter = false } = {}) {
  const len = [...m.name].reduce((n, c) => n + (c.charCodeAt(0) < 256 ? 0.6 : 1), 0), deco = c => h('span', { class: c, 'aria-hidden': 'true' });
  const title = h('p', { class: 'cdc-title' }, m.title), name = h('p', { class: 'cdc-name' + (len > 9 ? ' cdc-n3' : len > 6 ? ' cdc-n2' : ''), 'data-noi18n': !m.sample }, m.name);
  const sign = m.sign && signEl(m.sign), shirtEl = m.hp && h('div', { class: 'cdc-shirt' }, shirt({ no: m.hp.no, back: m.hp.back, hp: true }));
  // 中身は .cdc-c に入れ、カードの形（63.5×89mm）からはみ出すときは fitCard が文字を小さくする
  const el = h('article', { class: `cdc${m.hp ? ' cdc-hp' : ''}${enter && m.hp ? ' cdc-in' : ''}` }, h('div', { class: 'cdc-b' },
    [deco('cdc-ray'), deco('cdc-holo')],
    h('div', { class: 'cdc-c' },
      h('p', { class: 'cdc-k' }, 'テゲサポカード'),
      m.hp ? h('div', { class: 'cdc-hero' + (sign ? ' cdc-duo' : '') }, glints(), shirtEl, sign) : h('div', { class: 'cdc-hero cdc-me' }, glints(), title, name, sign),
      m.hp && [title, name],
      m.oshi && h('p', { class: 'cdc-oshi' }, h('span', { class: 'cdc-tag' }, '推し'), shirt(m.oshi, 'cd-mini'), h('span', {}, m.oshi.name)),
      m.stat && h('div', { class: 'cdc-since' }, h('p', { class: 'cdc-first' }, m.firstLine), h('p', { class: 'cdc-from' }, m.stat.from),
        h('ul', { class: 'cdc-stat' }, STATS.map(([k, n]) => h('li', {}, h('b', { 'data-n': String(m.stat[k]), 'data-noi18n': '' }, String(m.stat[k])), h('span', {}, n))))),
      (m.style || m.acc?.length > 0) && h('div', { class: 'cdc-row' },
        m.style && h('p', { class: 'cdc-style', 'data-noi18n': !!m.own }, m.style), m.acc?.map(snsEl)),
      m.bio && h('p', { class: 'cdc-bio', 'data-noi18n': '' }, m.bio),
      m.quiz && h('p', { class: 'cdc-quiz' }, h('span', { class: 'cdc-tag' }, 'クイズ'), h('span', {}, `${m.quiz.right}問正解`), m.quiz.title && h('span', {}, m.quiz.title)),
      m.swaps !== undefined && h('div', { class: 'cdc-foot' }, m.swaps > 0 && h('p', { class: 'cdc-swaps' }, `交換したカード：${m.swaps}枚`))),
    enter && m.hp && h('p', { class: 'cdc-enter', 'aria-hidden': 'true' }, `背番号${m.hp.no}、入場！`)), [deco('cdc-sheen'), deco('cdc-glare')]);
  return fitCard(el);
}

/** ポスト用の画像（スマホの縦画面 1080×1920）。カードと同じく、真ん中ぞろえで上から並べる。QR は入れない（QR は会った人にだけ見せる） */
export async function cardImage(m, logoUrl) {
  if (document.fonts?.ready) await document.fonts.ready;
  const W = 1080, H = 1920, CX = W / 2, TOP = 190, END = 1730, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), F = getComputedStyle(document.body).fontFamily, hp = m.hp;
  const FG = hp ? '#FFFFFF' : '#3A3236', SUB = hp ? '#FFFFFF' : '#7A6E73', INK = hp ? '#FFFFFF' : '#E62E8B';
  const fit = (t, x, y, max, w, px, color, min = 20) => { do { g.font = `${w} ${px}px ${F}`; px -= 2; } while (g.measureText(t).width > max && px >= min); g.fillStyle = color; g.fillText(t, x, y, max); };
  g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, W, H);
  const box = (x, y, w, h1, r) => { g.beginPath(); g.roundRect(x, y, w, h1, r); }, foil = (x0, y0, x1, y1, n) => { const f = g.createLinearGradient(x0, y0, x1, y1), C = ['#FF8CC6', '#C3B1FF', '#8FDCFF', '#B8F3E1', '#FFC4E1']; for (let i = 0; i <= n; i++) f.addColorStop(i / n, C[i % C.length]); return f; };
  const heart = (d, x, y, size, color) => { g.save(); g.translate(x - size / 2, y - size / 2); g.scale(size / 100, size / 100); g.fillStyle = color; g.fill(new Path2D(d)); g.restore(); };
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
  // 自己紹介は、長ければ折り返す（行の頭に「。」などが来ないように）
  const lines = []; g.font = `700 44px ${F}`;
  for (const c of m.bio || '') { const l = lines.at(-1); if (l === undefined || (g.measureText(l + c).width > 860 && !/[、。！？!?）」ー…]/.test(c))) lines.push(c); else lines[lines.length - 1] = l + c; }
  // サイン：ほかの項目が多いときは、少し小さくして収める
  const pen = m.sign && readPen(m.sign), rest = (hp ? 660 : 260) + (m.oshi ? 96 : 0) + (m.stat ? 330 : 0) + (m.style ? 78 : 0) + lines.length * 64 + (m.quiz ? 64 : 0) + (m.swaps > 0 ? 48 : 0), penH = Math.max(150, Math.min(400, END - TOP - rest - 120));
  // 上から並べるもの：[高さ, 描き方(上の位置)]。余った高さは、間と上下に分ける
  const list = [
    hp && [430, y => { g.save(); g.shadowColor = 'rgba(150,20,90,.28)'; g.shadowBlur = 34; g.shadowOffsetY = 16; g.fillStyle = PINK; g.translate(CX - 235, y - 10); g.scale(4.7, 4.7); g.fill(new Path2D(BODY)); g.restore(); draw({ ...hp, hp: true }, CX - 235, y - 10, 470); }],
    [100, y => {
      g.font = `800 54px ${F}`; const w = Math.min(700, g.measureText(m.title).width + 140), x0 = CX - w / 2;
      g.fillStyle = hp ? '#FFFFFF' : PINK; g.beginPath(); [[0, 0], [w, 0], [w - 28, 50], [w, 100], [0, 100], [28, 50]].forEach(([x, dy]) => g.lineTo(x0 + x, y + dy)); g.closePath(); g.fill();
      mid(m.title, CX, y + 69, w - 100, 800, 54, hp ? PINK : '#FFFFFF');
    }],
    [hp ? 130 : 160, y => mid(m.name, CX, y + (hp ? 112 : 138), 880, 800, hp ? 116 : 148, FG)],
    pen && [penH, y => {
      const k = penH / PEN_H; g.save(); g.translate(CX - PEN_W * k / 2, y); g.scale(k, k); g.lineCap = g.lineJoin = 'round'; g.lineWidth = 2.6; g.strokeStyle = hp ? '#FFFFFF' : '#111111';
      penPaths(pen).forEach(d => g.stroke(new Path2D(d))); g.restore();
    }],
    m.oshi && [96, y => {
      g.font = `800 52px ${F}`; const tw = Math.min(560, g.measureText(m.oshi.name).width), x0 = CX - (134 + 16 + 96 + 14 + tw) / 2;   // 推し → シャツ → 名前
      g.fillStyle = hp ? '#FFFFFF' : PINK; box(x0, y + 16, 134, 64, 32); g.fill(); mid('推し', x0 + 67, y + 62, 110, 800, 38, hp ? PINK : '#FFFFFF');
      draw(m.oshi, x0 + 150, y, 96); fit(m.oshi.name, x0 + 260, y + 67, tw + 2, 800, 52, FG);
    }],
    m.stat && [330, y => {
      g.fillStyle = hp ? 'rgba(255,255,255,.16)' : 'rgba(255,255,255,.82)'; box(90, y, W - 180, 330, 44); g.fill();
      mid(m.firstLine, CX, y + 66, 820, 700, 38, SUB); mid(m.stat.from, CX, y + 122, 820, 700, 36, FG);
      STATS.forEach(([k, n], i) => { const x = 90 + (W - 180) * (i * 2 + 1) / 6; mid(String(m.stat[k]), x, y + 236, 280, 800, 112, INK); mid(n, x, y + 290, 280, 700, 38, FG); });
    }],
    m.style && [78, y => { g.font = `700 40px ${F}`; const w = Math.min(860, g.measureText(m.style).width + 76); g.fillStyle = '#FFFFFF'; box(CX - w / 2, y, w, 78, 39); g.fill(); mid(m.style, CX, y + 53, w - 50, 700, 40, hp ? PINK : '#3A3236', 24); }],
    lines.length > 0 && [lines.length * 64, y => lines.forEach((t, i) => mid(t, CX, y + 48 + i * 64, 900, 700, 44, FG))],
    m.quiz && [64, y => {   // クイズ → 正解の数 → 称号
      const t = [`${m.quiz.right}問正解`, m.quiz.title].filter(Boolean).join('　'); g.font = `700 40px ${F}`;
      const tw = Math.min(680, g.measureText(t).width), x0 = CX - (150 + 18 + tw) / 2;
      g.fillStyle = hp ? '#FFFFFF' : PINK; box(x0, y + 4, 150, 56, 28); g.fill(); mid('クイズ', x0 + 75, y + 44, 126, 800, 34, hp ? PINK : '#FFFFFF');
      fit(t, x0 + 168, y + 46, tw + 2, 700, 40, FG);
    }],
    m.swaps > 0 && [48, y => mid(`交換したカード：${m.swaps}枚`, CX, y + 36, 860, 700, 36, SUB)],
  ].filter(Boolean);
  const sum = list.reduce((a, [n]) => a + n, 0), joints = list.length - 1 - (hp ? 1 : 0), gap = Math.min(64, (END - TOP - sum) / Math.max(1, joints));   // シャツと称号はくっつける
  let y = TOP + (END - TOP - sum - gap * joints) / 2; const at = list.map(([n], i) => { const v = y; y += n + (hp && i === 0 ? 0 : gap); return v; });
  // 虹色に光る枠 → 中の面 → うすい虹色 → 光の筋
  const HY = at[0] + (hp ? 200 : 130);   // 光の真ん中
  g.fillStyle = foil(36, 36, W - 36, 1780, 10); box(36, 36, W - 72, 1744, 76); g.fill();
  g.save(); box(58, 58, W - 116, 1700, 56); g.clip(); g.fillStyle = hp ? PINK : '#FFFFFF'; g.fillRect(0, 0, W, H);
  g.globalAlpha = hp ? 0.28 : 0.3; g.fillStyle = foil(0, 0, W, 1780, 9); g.fillRect(0, 0, W, H); g.globalAlpha = 1;
  const ray = g.createRadialGradient(CX, HY, 60, CX, HY, 1050); ray.addColorStop(0, hp ? 'rgba(255,255,255,.42)' : 'rgba(230,46,139,.3)'); ray.addColorStop(1, hp ? 'rgba(255,255,255,0)' : 'rgba(230,46,139,0)'); g.fillStyle = ray;
  for (let i = 0; i < 20; i++) { const t = i * Math.PI / 10; g.beginPath(); g.moveTo(CX, HY); g.arc(CX, HY, 1800, t, t + Math.PI / 20); g.fill(); }
  g.restore();
  // きらきらとハート：文字に重ならないよう、左右の端に
  const T = at[0];
  (hp ? [[170, T + 70, 78], [905, T + 40, 96], [890, T + 330, 58], [200, T + 350, 50], [790, T - 10, 34]] : [[190, T - 70, 84], [885, T - 90, 104], [700, T - 50, 38], [945, T + 112, 54], [130, T + 118, 46]]).forEach(([x, dy, z], i) => heart(GLINT, x, dy, z, hp ? '#FFFFFF' : ['#FF8CC6', '#C3B1FF', '#8FDCFF'][i % 3]));
  heart(HEART, hp ? 130 : 125, T + (hp ? 215 : 30), 64, hp ? '#FFFFFF' : '#E62E8B'); heart(HEART, hp ? 950 : 955, T + (hp ? 195 : 20), 54, hp ? '#FFFFFF' : '#FF8CC6');
  mid('テゲサポカード', CX, 138, 800, 800, 40, INK);
  list.forEach(([, fn], i) => fn(at[i]));
  try { const im = new Image(); im.src = logoUrl; await im.decode(); g.drawImage(im, 60, 1812, 316, 71); } catch { /* ロゴがなくても作る */ }
  g.textAlign = 'right'; g.fillStyle = '#7A6E73'; g.font = `700 27px ${F}`; g.fillText('テゲバのスタッツ（非公式サポーターサイト）', W - 60, 1860, 600);
  return new Promise((ok, ng) => cv.toBlob(b => (b ? ok(new File([b], 'tegesapo-card.png', { type: 'image/png' })) : ng(new Error('png'))), 'image/png'));
}
