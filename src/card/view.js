// テゲサポカードの見た目：画面のカード（DOM）と、ポスト用の画像（canvas）。文字はすべて文字として入れる（HTML にしない）
import { snsName } from '../lib/cardtext.js';
import { BASE, ZERO, GLOW_LINES, foilOf, sparkColors, putGlow, sparksOf, rimOf } from './glow.js';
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
/** 背番号のない推しの、シャツの絵：ジャーロくんは、丸顔の犬の、顔だけのシルエット（オリジナルの形）。監督は、黒いキャップ。どちらも、中に白い線や目・鼻を入れず、輪郭だけにする（笛は、小さいと背番号の6に見える） */
const MARKS = { dog: 'M50 41.9C53.3 41.9 55.6 42.5 57.8 43.6C61.3 38.6 68.8 40.5 71.2 47.1C72.6 51.8 71.2 56 68.3 56C66 56 64.1 53.6 62.8 51.8C65.5 61.6 60.3 70.1 50 70.1C39.7 70.1 34.5 61.6 37.2 51.8C35.9 53.6 34 56 31.7 56C28.9 56 27.4 51.8 28.9 47.1C31.2 40.5 38.7 38.6 42.2 43.6C44.4 42.5 46.7 41.9 50 41.9Z',
  cap: 'M38.7 57.8C38.7 49.3 44.1 42.7 53.2 41.5L53.2 41.1C53.2 40.2 55.6 40.2 55.8 41.1L55.8 41.5C63.3 42.7 67.6 48.4 68.5 54.2L68.4 59.3C68.4 59.9 67.9 60.2 67.3 60.3C65.8 60.7 63.7 61 61.5 61C59.9 65.5 56.8 68.5 52.8 69.4C50.6 69.9 47.7 69.4 44.9 68C41.2 66.1 36.3 64.2 32.3 65.7C31.5 65.8 31.3 65.3 31.7 64.9C33.4 63.2 36.3 59.6 38.7 57.8Z' };
const PINK = '#E62E8B', LINE = '#111111';
/** 背番号のないシャツの絵と、その色。[形, 色] */
const markOf = m => [MARKS[m] || HEART, m === 'cap' ? LINE : PINK];
/** 背番号の置き方：数字ごとの形と横の位置、全体の倍率と左上 */
export function numLayout(no) {
  let w = 0; const ds = [...String(no)].map(c => { const [d, a] = NUMS[c], x = w; w += a; return [d, x]; });
  const k = Math.min(1, NUM_MAX / w);
  return { ds, k, x: NUM_C[0] - w * k / 2, y: NUM_C[1] - NUM_H * k / 2 };
}
/** no 0＝箱推し（ハート）、null＝推しを見せない（無地）。box：見せる範囲（写真用の左半分・右半分） */
export function shirt({ no, mark }, cls = '', box = '0 0 100 100') {
  const svg = s('svg', { viewBox: box, class: 'cd-shirt ' + cls, 'aria-hidden': 'true' });
  svg.append(s('path', { d: BODY, fill: '#FFFFFF' }), s('path', { d: LINES, fill: LINE, 'fill-rule': 'evenodd', stroke: LINE, 'stroke-width': LINE_W, 'stroke-linejoin': 'round' }));
  if (no === 0) { const [d, fill] = markOf(mark); svg.append(s('path', { d, fill, class: mark === 'cap' ? 'cd-ink' : '' })); }
  else if (no) {
    const { ds, k, x, y } = numLayout(no), put = a => ds.map(([d, dx]) => s('path', { d, transform: `translate(${dx} 0)`, ...a }));
    svg.append(s('g', { class: 'cd-no' }, s('g', { transform: `translate(${x} ${y}) scale(${k})` },
      ...put({ fill: 'none', stroke: LINE, 'stroke-width': NUM_W, 'stroke-linejoin': 'round' }), ...put({ fill: '#FFFFFF' }))));
  }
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

// 上に、名前とサインを大きく出す（推しの背番号は、下の行に小さく）
// シャツのまわりの、きらきらとハート（場所と大きさは card.css の .cdc-s1〜7）
const glints = () => Array.from({ length: 7 }, (_, i) => i + 1).map(i => s('svg', { viewBox: '0 0 100 100', class: `cdc-s cdc-s${i}`, 'aria-hidden': 'true' }, s('path', { d: i % 3 ? GLINT : HEART })));
// 交換した人数で増える、きらきらの粒（glow.js）。3つの組に分けて、ずらして光らせる（1つずつ動かすより軽い）
const spot = (x, y, z) => `translate(${(x - z / 2).toFixed(2)} ${(y - z / 2).toFixed(2)}) scale(${(z / 100).toFixed(4)})`;
const stars = (list, cls) => list.length > 0 && s('svg', { viewBox: '0 0 63.5 89', class: `cdc-dust ${cls}`, 'aria-hidden': 'true' }, ...[0, 1, 2].map(n => s('g', {}, ...list.filter((_, i) => i % 3 === n).map(([x, y, z, c]) => s('path', { d: GLINT, transform: spot(x, y, z), class: ['', 'cdc-f2', 'cdc-w'][c] })))));
// X・Instagram のアイコン（src/components/LinkItem.astro と同じ絵。ロゴは各サービスの決まりどおり黒1色で、色を付けない）
const SNS_ART = {
  x: () => [s('path', { fill: 'currentColor', d: 'M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z' })],
  web: () => [s('path', { fill: 'none', stroke: 'currentColor', 'stroke-width': '1.9', 'stroke-linecap': 'round', d: 'M12 2.5a9.5 9.5 0 100 19 9.5 9.5 0 000-19zM2.5 12h19M12 2.5c5.2 5.4 5.2 13.6 0 19M12 2.5c-5.2 5.4-5.2 13.6 0 19' })],
  ig: () => [s('g', { fill: 'none', stroke: 'currentColor', 'stroke-width': '2.2' }, s('rect', { x: 2.1, y: 2.1, width: 19.8, height: 19.8, rx: 5.8 }), s('circle', { cx: 12, cy: 12, r: 4.9 }), s('circle', { cx: 18.2, cy: 5.8, r: 1.4, fill: 'currentColor', stroke: 'none' }))],
};
/** アカウントのアイコン。リンクを押したときは、カードの動き（タップ）を起こさない */
const snsEl = ({ k, id, href, open, off }) => {
  const label = k === 'web' ? `Web ${id}` : `${snsName(k)} @${id}`, art = s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, ...SNS_ART[k]()), cls = 'cdc-sns' + (off ? ' cdc-off' : '');
  // Webサイトは、押すと、開く前に行き先を確かめる窓を出す
  if (open) return h('button', { type: 'button', class: cls, 'aria-label': label, title: label, 'data-noi18n': '', on: { click: e => { e.stopPropagation(); open(); } } }, art);
  return href ? h('a', { class: cls, href, target: '_blank', rel: 'noopener noreferrer', 'aria-label': label, title: label, 'data-noi18n': '', on: { click: e => e.stopPropagation() } }, art)
    : h('span', { class: cls, role: 'img', 'aria-label': label, 'data-noi18n': '' }, art);
};
/** 手書きのサイン（黒いペン） */
export const signEl = sign => { const l = readPen(sign); return l && s('svg', { viewBox: `0 0 ${PEN_W} ${PEN_H}`, class: 'cdc-sign', role: 'img', 'aria-label': 'サイン' }, ...penPaths(l).map(d => s('path', { d, pathLength: 1 }))); };
/** 裏向きで届いたカード。めくるまで、中身は出さない */
export const giftEl = () => h('article', { class: 'cdc cdc-gift' }, h('div', { class: 'cdc-b' }, h('span', { class: 'cdc-ray', 'aria-hidden': 'true' }), h('span', { class: 'cdc-holo', 'aria-hidden': 'true' }),
  h('div', { class: 'cdc-c' }, h('p', { class: 'cdc-k' }, 'テゲサポカード'), h('div', { class: 'cdc-hero' }, glints(), s('svg', { viewBox: '0 0 100 100', class: 'cdc-heart', 'aria-hidden': 'true' }, s('path', { d: HEART }))),
    h('button', { type: 'button', class: 'cdc-tap' }, 'タップするとめくれます'))), h('span', { class: 'cdc-sheen', 'aria-hidden': 'true' }), h('span', { class: 'cdc-glare', 'aria-hidden': 'true' }));
/** m：{ name, sample, oshi:{no,name,pos}|null（見せない）, style, own（style が自分の言葉）, sign, bio, acc:[{k:'x'|'ig',id,href} か {k:'web',id,open}]（href・open があるときだけ押せる。off：相手に見せない設定。自分のカードでだけ、うすく出す）, glow（交換した人数で変わる光。自分のカードだけ。glow.js） } */
export function cardEl(m) {
  const len = [...m.name].reduce((n, c) => n + (c.charCodeAt(0) < 256 ? 0.6 : 1), 0), deco = c => h('span', { class: c, 'aria-hidden': 'true' });
  const name = h('p', { class: 'cdc-name' + (len > 9 ? ' cdc-n3' : len > 6 ? ' cdc-n2' : ''), 'data-noi18n': !m.sample }, m.name);
  const sign = m.sign && signEl(m.sign);
  // 推し・応援スタイル・自己紹介は、どれも同じ形の行（左に見出し、右に中身）
  const row = (t, ...kids) => h('p', { class: 'cdc-line' }, h('span', { class: 'cdc-tag' }, t), h('span', { class: 'cdc-val' }, kids));
  const info = [
    m.oshi && row('推し', shirt(m.oshi, 'cd-mini'), h('span', {}, m.oshi.name)),
    m.style && row('応援スタイル', h('span', { 'data-noi18n': !!m.own }, m.style)),
    m.bio && row('自己紹介', h('span', { 'data-noi18n': '' }, m.bio)),
  ].filter(Boolean);
  // 中身は .cdc-c に入れ、カードの形（63.5×89mm）からはみ出すときは fitCard が文字を小さくする
  const el = h('article', { class: 'cdc' }, h('div', { class: 'cdc-b' },
    [deco('cdc-ray'), deco('cdc-holo'), stars(sparksOf(m.glow || 0), '')],
    h('div', { class: 'cdc-c' },
      h('p', { class: 'cdc-k' }, 'テゲサポカード'),
      h('div', { class: 'cdc-hero cdc-me' }, glints(), name, sign, m.acc?.length > 0 && h('div', { class: 'cdc-row' }, m.acc.map(snsEl))),
      info.length > 0 && h('div', { class: 'cdc-info' }, info))), [deco('cdc-sheen'), stars(rimOf(m.glow || 0).map(x => [...x, 2]), 'cdc-rim'), deco('cdc-glare')]);
  return fitCard(putGlow(el, m.glow));
}

/** ポスト用の画像（1080×1588）。カードは画面と同じ 63.5×89mm の比で、並びも同じ（上に名前とサイン、下に白い枠）。その下にロゴと「非公式」の1行。QR は入れない（QR は会った人にだけ見せる） */
export async function cardImage(m, logoUrl) {
  if (document.fonts?.ready) await document.fonts.ready;
  // カードは (M, M) から CW×CH。B：カードの下の端、TOP〜END：中身を置けるところ
  const W = 1080, M = 36, CW = W - M * 2, CH = Math.round((CW * 89) / 63.5), B = M + CH, H = B + 139, CX = W / 2, TOP = 176, END = B - 76, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), F = getComputedStyle(document.body).fontFamily, lv = m.glow || 0, own = foilOf(lv), none = m.glow === 0;   // own：交換した人数で変わる色
  const FG = '#3A3236', INK = '#E62E8B';
  const fit = (t, x, y, max, w, px, color, min = 20) => { do { g.font = `${w} ${px}px ${F}`; px -= 2; } while (g.measureText(t).width > max && px >= min); g.fillStyle = color; g.fillText(t, x, y, max); };
  g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, W, H);
  const box = (x, y, w, h1, r) => { g.beginPath(); g.roundRect(x, y, w, h1, r); }, foil = (x0, y0, x1, y1, n) => { const f = g.createLinearGradient(x0, y0, x1, y1), C = own || (none ? ZERO : BASE); for (let i = 0; i <= n; i++) f.addColorStop(i / n, C[i % C.length]); return f; };
  const heart = (d, x, y, size, color) => { g.save(); g.translate(x - size / 2, y - size / 2); g.scale(size / 100, size / 100); g.fillStyle = color; g.fill(new Path2D(d)); g.restore(); };
  const draw = (o, x, y, size) => {
    g.save(); g.translate(x, y); g.scale(size / 100, size / 100);
    const lines = new Path2D(LINES); g.lineJoin = 'round';
    g.fillStyle = '#FFFFFF'; g.fill(new Path2D(BODY)); g.fillStyle = g.strokeStyle = LINE; g.lineWidth = LINE_W; g.fill(lines, 'evenodd'); g.stroke(lines);
    if (o.no === 0) { const [d, fill] = markOf(o.mark); g.fillStyle = fill; g.fill(new Path2D(d)); }
    else if (o.no) {
      const { ds, k, x: nx, y: ny } = numLayout(o.no), each = fn => ds.forEach(([d, dx]) => { g.save(); g.translate(dx, 0); fn(new Path2D(d)); g.restore(); });
      g.save(); g.translate(nx, ny); g.scale(k, k); g.lineWidth = NUM_W; each(p => g.stroke(p)); g.fillStyle = '#FFFFFF'; each(p => g.fill(p)); g.restore();
    }
    g.restore();
  };
  const mid = (t, x, y, max, w, px, color, min) => { g.textAlign = 'center'; fit(t, x, y, max, w, px, color, min); g.textAlign = 'left'; };
  // 文を幅で折り返す（行の頭に「。」や小さい「ェ」などが来ないように）
  const wrap = (t, max) => { const l = []; g.font = `700 40px ${F}`; for (const c of t) { const x = l.at(-1); if (x === undefined || (g.measureText(x + c).width > max && !/[、。！？!?）」ー…ぁぃぅぇぉっゃゅょァィゥェォッャュョ]/.test(c))) l.push(c); else l[l.length - 1] = x + c; } return l; };
  // 推し・応援スタイル・自己紹介：白い枠に、同じ形の行（左に見出し、右に中身）で並べる
  const rows = [
    m.oshi && ['推し', [m.oshi.name], m.oshi],
    m.style && ['応援スタイル', wrap(m.style, 606)],
    m.bio && ['自己紹介', wrap(m.bio, 606)],
  ].filter(Boolean).map(([t, l, o]) => ({ t, l, o, h: Math.max(o ? 76 : 60, l.length * 54) }));
  const infoH = rows.length ? rows.reduce((a, r) => a + r.h, 0) + (rows.length - 1) * 20 + 68 : 0;
  // サイン：ほかの項目が多いときは、少し小さくして収める
  const pen = m.sign && readPen(m.sign), top = END - infoH, penH = Math.max(150, Math.min(480, top - TOP - 160 - 110));   // top：白い枠の上の端
  // 名前とサイン：[高さ, 描き方(上の位置)]。白い枠より上の真ん中に置く
  const list = [
    [160, y => mid(m.name, CX, y + 138, 880, 800, 148, FG)],
    pen && [penH, y => {
      const k = penH / PEN_H; g.save(); g.translate(CX - PEN_W * k / 2, y); g.scale(k, k); g.lineCap = g.lineJoin = 'round'; g.lineWidth = 2.6; g.strokeStyle = '#111111';
      penPaths(pen).forEach(d => g.stroke(new Path2D(d))); g.restore();
    }],
  ].filter(Boolean);
  const info = y => {
      g.fillStyle = 'rgba(255,255,255,.94)'; box(90, y, 900, infoH, 40); g.fill(); let t = y + 34;
      for (const r of rows) {
        const line = t + (r.l.length > 1 ? 0 : (r.h - 60) / 2);   // 1行なら上下の真ん中、2行からは見出しを1行目に合わせる
        g.fillStyle = PINK; box(118, line, 220, 60, 30); g.fill(); mid(r.t, 228, line + 41, 196, 800, 31, '#FFFFFF');
        if (r.o) draw(r.o, 360, t, 76);
        r.l.forEach((x, i) => fit(x, r.o ? 450 : 362, line + 44 + i * 54, r.o ? 516 : 610, 700, 40, '#3A3236')); t += r.h + 20;
      }
  };
  const sum = list.reduce((a, [n]) => a + n, 0), joints = list.length - 1, gap = Math.min(40, (top - TOP - sum) / Math.max(1, joints));
  let y = TOP + (top - TOP - sum - gap * joints) / 2; const at = list.map(([n]) => { const v = y; y += n + gap; return v; });
  // 光る枠 → 中の面 → うすい光 → 光の筋 → きらきらの粒
  const HY = at[0] + 80;   // 光の真ん中
  g.fillStyle = foil(M, M, W - M, B, 10); box(M, M, CW, CH, 64); g.fill();
  const rim = 22 + lv * 1.6; g.save(); box(M + rim, M + rim, CW - rim * 2, CH - rim * 2, 47); g.clip(); g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, W, H);
  g.globalAlpha = lv === GLOW_LINES.length ? 0.6 : 0.3 + lv * 0.015; g.fillStyle = foil(0, 0, W, B, 9); g.fillRect(0, 0, W, H); g.globalAlpha = 1;
  // 光の筋：1000人だけは、濃いピンクと白を交互にする（cardface.css の .cdc-gmax と同じ）
  const top10 = lv === GLOW_LINES.length, beam = (c, a) => { const f = g.createRadialGradient(CX, HY, 60, CX, HY, 1050); f.addColorStop(0, c + a); f.addColorStop(1, `${c}00`); return f; };
  const main = beam(own ? own[0] : '#E62E8B', top10 ? '8C' : none ? '1A' : '4D'), white = top10 && beam('#FFFFFF', 'A6');
  for (let i = 0; i < 40; i++) { const f = i % 2 ? white : main, t = i * Math.PI / 20; if (!f) continue; g.fillStyle = f; g.beginPath(); g.moveTo(CX, HY); g.arc(CX, HY, 1800, t, t + Math.PI / 20); g.fill(); }
  g.restore();
  const mm = CW / 63.5, dust = lv ? sparkColors(lv) : []; sparksOf(lv).forEach(([x, y, z, c]) => heart(GLINT, M + x * mm, M + y * mm, z * mm, dust[c])); rimOf(lv).forEach(([x, y, z]) => heart(GLINT, M + x * mm, M + y * mm, z * mm, '#FFFFFF'));
  // きらきらとハート：文字に重ならないよう、左右の端に
  const T = at[0];
  [[190, T - 70, 84], [885, T - 90, 104], [700, T - 50, 38], [950, T - 20, 54], [125, T + 190, 46]].slice(0, none ? 2 : 5).forEach(([x, dy, z], i) => heart(GLINT, x, dy, z, own ? dust[i % 2] : '#F58FCB'));
  heart(HEART, 125, T - 10, 64, '#E62E8B'); heart(HEART, 955, T + 190, 54, '#FF8CC6');
  mid('テゲサポカード', CX, 138, 800, 800, 40, INK);
  list.forEach(([, fn], i) => fn(at[i])); if (infoH) info(top);
  try { const im = new Image(); im.src = logoUrl; await im.decode(); g.drawImage(im, 60, B + 32, 316, 71); } catch { /* ロゴがなくても作る */ }
  g.textAlign = 'right'; g.fillStyle = '#7A6E73'; g.font = `700 27px ${F}`; g.fillText('テゲバのスタッツ（非公式サポーターサイト）', W - 60, B + 80, 600);
  return new Promise((ok, ng) => cv.toBlob(b => (b ? ok(new File([b], 'tegesapo-card.png', { type: 'image/png' })) : ng(new Error('png'))), 'image/png'));
}
