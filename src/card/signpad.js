// サインを書くところ：指・ペン・マウスで線を引く。書いた線は、保存するときに小さな文字にする（src/lib/cardpen.js）
import { h, s } from './view.js';
import { makePen, readPen, penPaths, PEN_W, PEN_H } from '../lib/cardpen.js';

const MAX = 30;   // 線の数の上限
/** @returns {{ el, value() }} value：サインの文字。空なら ''（サインなし）、小さすぎるときは null */
export function signPad(sign, touched) {
  let lines = readPen(sign) || [], kept = lines.length ? sign : null, now = null;   // kept：書き直していないときは、前の文字をそのまま使う
  const svg = s('svg', { viewBox: `0 0 ${PEN_W} ${PEN_H}`, class: 'cdc-sign', 'aria-hidden': 'true' }), hint = h('span', { class: 'cd-pad-t', 'aria-hidden': 'true' }, 'ここに書く');
  const pad = h('div', { class: 'cd-pad', role: 'img', 'aria-label': 'サインを書くところ' }, hint, svg);
  const paint = () => { svg.replaceChildren(...penPaths(lines).map(d => s('path', { d }))); hint.hidden = lines.length > 0; undo.disabled = clear.disabled = !lines.length; };
  const tool = (label, fn) => h('button', { type: 'button', class: 'cd-btn cd-sub', on: { click: () => { fn(); kept = null; touched(); paint(); } } }, label);
  const undo = tool('1つ戻す', () => lines.pop()), clear = tool('全部消す', () => { lines = []; });
  const at = e => { const r = svg.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * PEN_W, (e.clientY - r.top) / r.height * PEN_H]; };
  pad.addEventListener('pointerdown', e => {
    if (now || !e.isPrimary || e.button || lines.length >= MAX) return;
    e.preventDefault(); pad.setPointerCapture(e.pointerId); now = [at(e)]; lines.push(now); kept = null; touched(); paint();
  });
  pad.addEventListener('pointermove', e => {
    if (!now || !e.isPrimary) return;
    for (const x of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) { const p = at(x), q = now.at(-1); if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.7) now.push(p); }
    paint();
  });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(n, () => { now = null; });
  paint();
  return { el: h('div', { class: 'cd-pad-w' }, pad, h('div', { class: 'cd-row' }, undo, clear)), value: () => kept ?? (lines.length ? makePen(lines) || null : '') };
}
