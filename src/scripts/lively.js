// サイト全体の「動き」：舞う花びら・流れる帯・押したときの手ごたえ（いまはテスト用サイトだけ。見た目は src/styles/lively.css）
// ・動かすのは transform・scale・opacity だけ。「動きを減らす」設定の端末では、どれも動かさない
// ・花びらと帯は、時計から「いまの位置」を決める。だからページを移っても、続きから動いて見える
// ・ページの切りかえ（横にスクロール）は CSS と src/config/inline.js の SWEEP_EARLY
const root = document.documentElement;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const KEY = 'tg:still';
const now = () => Date.now() / 1000;
const store = { get: () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } }, set: v => { try { localStorage.setItem(KEY, v ? '1' : '0'); } catch { /* 覚えられなくても止まる */ } } };

const PETAL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1C19 6 21 14 12 23 3 14 5 6 12 1Z"/><path class="pt-v" d="M12 5v15M12 11l3-2.6M12 11L9 8.4M12 16l3.4-3M12 16l-3.4-3"/></svg>';

/* ---- 背景に舞うブーゲンビリアの花びら（カードのうしろ。数字や文字にはかぶらない） ---- */
function petals() {
  const box = document.createElement('div');
  box.className = 'petals';
  box.setAttribute('aria-hidden', 'true');
  const n = innerWidth < 700 ? 12 : 18, t = now();
  for (let i = 0; i < n; i++) {
    // 決まった計算でばらつかせる（ページを移っても同じ花びらになるように、乱数は使わない）
    const r = k => { const v = Math.sin((i + 1) * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
    const p = document.createElement('i'), fall = 16 + r(1) * 14, sway = 3 + r(2) * 3, spin = 6 + r(3) * 8;
    const set = (k, v) => p.style.setProperty(k, v);
    set('--x', `${((i + r(4)) / n * 100).toFixed(1)}%`);
    set('--s', `${(14 + r(5) * 16).toFixed(0)}px`);
    set('--o', (0.22 + r(6) * 0.3).toFixed(2));
    set('--fall', `${fall.toFixed(2)}s`); set('--fall-at', `${(-((t + r(7) * fall) % fall)).toFixed(2)}s`);
    set('--sway', `${sway.toFixed(2)}s`); set('--sway-at', `${(-(t % (sway * 2))).toFixed(2)}s`);
    set('--spin', `${spin.toFixed(2)}s`); set('--spin-at', `${(-(t % spin)).toFixed(2)}s`);
    p.innerHTML = `<b><u>${PETAL}</u></b>`;
    box.append(p);
  }
  document.body.prepend(box);
}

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

/* ---- 押したときの手ごたえ：ぷにっと沈んで、花びらがはじける ---- */
// ボタンの形をしたものだけ（文の中のリンクは動かさない）
const pressable = t => {
  const el = t instanceof Element && t.closest('a, button, summary, [role="button"]');
  return el && !el.disabled && getComputedStyle(el).display !== 'inline' ? el : null;
};
let held = null;
const letGo = () => {
  if (!held) return;
  const { el, to, a } = held; held = null;
  a.cancel();
  el.animate({ scale: [to, 1 + (1 - to) * 0.8, 1 - (1 - to) * 0.25, 1] }, { duration: 380, easing: 'ease-out' });
};
let fx = null, alive = 0;
function burst(x, y) {
  if (alive > 40) return;
  if (!fx) {
    fx = document.createElement('div');
    fx.className = 'petal-fx';
    fx.setAttribute('aria-hidden', 'true');
    fx.popover = 'manual';   // メニューや「?」の吹き出しが開いていても、いちばん上に出す
    document.body.append(fx);
  }
  if (!alive) { if (fx.matches(':popover-open')) fx.hidePopover(); fx.showPopover(); }
  const n = 9, turn = Math.random() * 360;
  for (let i = 0; i < n; i++) {
    const p = document.createElement('i'), a = (turn + i * 360 / n + Math.random() * 24) * Math.PI / 180, d = 34 + Math.random() * 44;
    if (i % 3 === 2) p.className = 'gold';
    p.innerHTML = PETAL;
    fx.append(p); alive++;
    const dx = Math.cos(a) * d, dy = Math.sin(a) * d, r = (Math.random() - 0.5) * 540;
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
    held = { el, to, a: el.animate({ scale: [1, to] }, { duration: 90, fill: 'forwards', easing: 'ease-out' }) };
  }, { passive: true });
  for (const t of ['pointerup', 'pointercancel', 'blur']) addEventListener(t, letGo, { passive: true });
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
  petals();
  touchFeel();
}
