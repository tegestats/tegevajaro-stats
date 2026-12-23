// サイト全体の「動き」：流れる帯・押したときの手ごたえ（いまはテスト用サイトだけ。見た目は src/styles/lively.css）
// ・動かすのは transform・scale・opacity だけ。「動きを減らす」設定の端末では、どれも動かさない
// ・帯は、時計から「いまの位置」を決める。だからページを移っても、続きから動いて見える
// ・ページの切りかえ（横にスクロール）は CSS と src/config/inline.js の SWEEP_EARLY
const root = document.documentElement;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const KEY = 'tg:still';
const now = () => Date.now() / 1000;
const store = { get: () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } }, set: v => { try { localStorage.setItem(KEY, v ? '1' : '0'); } catch { /* 覚えられなくても止まる */ } } };

const HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21C5 15.4 2 12 2 8.1 2 5 4.4 2.8 7.2 2.8c2 0 3.8 1.1 4.8 2.9 1-1.8 2.8-2.9 4.8-2.9C19.6 2.8 22 5 22 8.1c0 3.9-3 7.3-10 12.9Z"/></svg>';

/* ---- 流れる帯：中身をもう1つ並べ、半分だけ動かしてくり返す ---- */
function ticker(tk) {
  const run = tk.querySelector('.tk-run'), set = run.firstElementChild, btn = tk.querySelector('.tk-stop');
  const twin = set.cloneNode(true);
  twin.setAttribute('aria-hidden', 'true');
  twin.querySelectorAll('a').forEach(a => { a.tabIndex = -1; });
  run.append(twin);
  const sec = Math.max(20, set.offsetWidth / 55);   // 1秒に55px
  run.style.setProperty('--tk', `${sec.toFixed(2)}s`);
  run.style.setProperty('--tk-at', `${(-(now() % sec)).toFixed(2)}s`);
  tk.classList.add('go');
  const show = v => {
    root.classList.toggle('still', v);
    btn.setAttribute('aria-pressed', String(v));
  };
  show(store.get());
  btn.hidden = false;
  btn.addEventListener('click', () => { const v = !root.classList.contains('still'); store.set(v); show(v); });
}

/* ---- 押したときの手ごたえ：ぷにっと沈んで、ハートがはじける ---- */
// ボタンの形をしたものだけ（文の中のリンクは動かさない）
const pressable = t => {
  const el = t instanceof Element && t.closest('a, button, summary, [role="button"]');
  return el && !el.disabled && getComputedStyle(el).display !== 'inline' ? el : null;
};
// 上のメニューは、指を離しても次のページが出るまで沈めたままにし、戻る動きは次のページの丸が続きをする（lively.css の nav-press）
const NAV = '.site-nav > ul > li > a:not([aria-current="page"])';
let held = null, wait = 0;
const letGo = e => {
  clearTimeout(wait);
  if (!held) return;
  if (e?.type === 'pointerup' && held.el.matches(NAV)) { wait = setTimeout(letGo, 500); return; }
  const { el, to, a } = held; held = null;
  el.classList.remove('pressed');
  a.cancel();
  el.animate({ scale: [to, 1 + (1 - to) * 0.8, 1 - (1 - to) * 0.25, 1] }, { duration: 380, easing: 'ease-out' });
};
let fx = null, alive = 0;
function burst(x, y) {
  if (alive > 40) return;
  if (!fx) {
    fx = document.createElement('div');
    fx.className = 'heart-fx';
    fx.setAttribute('aria-hidden', 'true');
    fx.popover = 'manual';   // メニューや「?」の吹き出しが開いていても、いちばん上に出す
    document.body.append(fx);
  }
  if (!alive) { if (fx.matches(':popover-open')) fx.hidePopover(); fx.showPopover(); }
  const n = 9, turn = Math.random() * 360;
  for (let i = 0; i < n; i++) {
    const p = document.createElement('i'), a = (turn + i * 360 / n + Math.random() * 24) * Math.PI / 180, d = 34 + Math.random() * 44;
    if (i % 3 === 2) p.className = 'gold';
    p.innerHTML = HEART;
    fx.append(p); alive++;
    const dx = Math.cos(a) * d, dy = Math.sin(a) * d, r = (Math.random() - 0.5) * 70;   // 回しすぎるとハートに見えないので、少し傾けるだけ
    const at = (mx, my, rr, s) => `translate(${(x + mx).toFixed(1)}px, ${(y + my).toFixed(1)}px) rotate(${rr.toFixed(0)}deg) scale(${s})`;
    p.animate([
      { transform: at(0, 0, 0, 0.3), opacity: 1, easing: 'cubic-bezier(.1, .8, .3, 1)' },
      { transform: at(dx, dy, r * 0.6, 1), opacity: 1, offset: 0.45, easing: 'ease-in' },
      { transform: at(dx * 1.15, dy + 46, r, 0.7), opacity: 0 },
    ], { duration: 620 + Math.random() * 240, fill: 'both' }).finished.catch(() => {}).then(() => { p.remove(); if (!--alive && fx.matches(':popover-open')) fx.hidePopover(); });
  }
}
function touchFeel() {
  addEventListener('pointerdown', e => {
    const el = !e.button && pressable(e.target);
    if (!el) return;
    letGo();
    const to = 1 - Math.min(0.08, 10 / Math.max(el.offsetWidth, 1));   // 大きいものほど、少しだけ沈む
    if (el.matches(NAV)) el.classList.add('pressed');
    held = { el, to, a: el.animate({ scale: [1, to] }, { duration: 90, fill: 'forwards', easing: 'ease-out' }) };
  }, { passive: true });
  for (const t of ['pointerup', 'pointercancel', 'blur', 'pagehide']) addEventListener(t, letGo, { passive: true });
  addEventListener('click', e => {
    const el = pressable(e.target);
    if (!el) return;
    if (e.detail) return burst(e.clientX, e.clientY);
    const r = el.getBoundingClientRect();   // キーボードで押したとき
    burst(r.left + Math.min(r.width / 2, 120), r.top + r.height / 2);
  }, { capture: true });
  // まとまり（アコーディオン）を開いたとき：中のカードが順番に出てくる
  document.addEventListener('click', e => {
    const d = e.target instanceof Element && e.target.closest('summary.acc-h')?.parentElement;
    if (!d || d.open) return;
    requestAnimationFrame(() => {
      if (!d.open) return;
      [...(d.querySelector('.acc-b > .grid') || d.querySelector('.acc-b')).children].slice(0, 8).forEach((c, i) =>
        c.animate([{ opacity: 0, transform: 'translateY(26px) scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: i * 55, fill: 'backwards', easing: 'cubic-bezier(.2, 1.3, .4, 1)' }));
    });
  });
}

if (!still) {
  const tk = document.querySelector('.tk');
  if (tk) ticker(tk);
  touchFeel();
}
