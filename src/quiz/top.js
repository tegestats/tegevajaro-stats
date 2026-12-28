// トップの「今日のクイズ」：今日答えた問題に印をつける
import { LEVELS, superDay } from './core.js';
import { load, today } from './store.js';
const el = document.querySelector('.qz-top');
function paint() {
  const d = today(!!el.dataset.test), s = superDay(d), log = load().log;
  const done = new Set(log.filter(l => l.k === d && l.lv !== 'super').map(l => l.lv));
  if (s && log.some(l => l.k === s && l.lv === 'super')) done.add('super');
  for (const p of el.querySelectorAll('[data-q]')) p.classList.toggle('on', done.has(p.dataset.q));
  el.querySelector('[data-q="super"]').hidden = !s;
  const all = done.size >= LEVELS.length + (s ? 1 : 0);
  el.querySelector('[data-go]').textContent = all ? '図鑑を見る' : '答える';
  el.hash = all ? 'zukan' : '';
}
if (el) { paint(); addEventListener('pageshow', paint); document.addEventListener('visibilitychange', () => { if (!document.hidden) paint(); }); }
