// サイト全体の「動き」：流れる帯・押したときの手ごたえ（見た目は src/styles/lively.css）
// ・動かすのは transform・scale・opacity だけ。「動きを減らす」設定の端末では、どれも動かさない
// ・帯は、時計から「いまの位置」を決める。だからページを移っても、続きから動いて見える
// ・ページの切りかえ（横にスクロール）は CSS と src/config/inline.js の SWEEP_EARLY
const root = document.documentElement;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const KEY = 'tg:still';
const now = () => Date.now() / 1000;
const store = {
  get: () => {
    try {
      return localStorage.getItem(KEY) === '1';
    } catch {
      return false;
    }
  },
  set: v => {
    try {
      localStorage.setItem(KEY, v ? '1' : '0');
    } catch {
      /* 覚えられなくても止まる */
    }
  },
};

/* ---- 流れる帯：中身をもう1つ並べ、半分だけ動かしてくり返す ---- */
function ticker(tk) {
  const run = tk.querySelector('.tk-run'),
    set = run.firstElementChild,
    btn = tk.querySelector('.tk-stop');
  const twin = set.cloneNode(true);
  twin.setAttribute('aria-hidden', 'true');
  twin.querySelectorAll('a').forEach(a => {
    a.tabIndex = -1;
  });
  run.append(twin);
  const sec = Math.max(20, set.offsetWidth / 55); // 1秒に55px
  run.style.setProperty('--tk', `${sec.toFixed(2)}s`);
  run.style.setProperty('--tk-at', `${(-(now() % sec)).toFixed(2)}s`);
  tk.classList.add('go');
  const show = v => {
    root.classList.toggle('still', v);
    btn.setAttribute('aria-pressed', String(v));
  };
  show(store.get());
  btn.hidden = false;
  btn.addEventListener('click', () => {
    const v = !root.classList.contains('still');
    store.set(v);
    show(v);
  });
}

/* ---- 押したときの手ごたえ：ぷにっと沈んで、ハートが舞い上がる ---- */
// ボタンの形をしたものだけ（文の中のリンクは動かさない）
const pressable = t => {
  const el = t instanceof Element && t.closest('a, button, summary, [role="button"]');
  return el && !el.disabled && getComputedStyle(el).display !== 'inline' ? el : null;
};
// 上のメニューは、指を離しても次のページが出るまで沈めたままにし、戻る動きは次のページの丸が続きをする（lively.css の nav-press）
const NAV = '.site-nav > ul > li > a:not([aria-current="page"])';
let held = null,
  wait = 0;
const letGo = e => {
  clearTimeout(wait);
  if (!held) return;
  if (e?.type === 'pointerup' && held.el.matches(NAV)) {
    wait = setTimeout(letGo, 500);
    return;
  }
  const { el, to, a } = held;
  held = null;
  el.classList.remove('pressed');
  a.cancel();
  el.animate({ scale: [to, 1 + (1 - to) * 0.8, 1 - (1 - to) * 0.25, 1] }, { duration: 380, easing: 'ease-out' });
};
// ハートは押した場所ではじけて、その場でふわっと舞い上がる。動かすのは src/config/inline.js の HEARTS_EARLY（ページを移っても、次のページで続きが舞う）
const RARE = 1 / 20;
function burst(x, y) {
  if (!window.tgHearts || tgHearts([]) > 32) return;
  const n = 9,
    turn = Math.random() * 360,
    rnd = (a, b) => a + Math.random() * (b - a);
  const rare = Math.random() < RARE ? 1 + Math.floor(Math.random() * 2) : 0; // たまに、9つのうち3つがボールか日向夏になる
  const low = Math.max(0, 130 - y) * 0.6; // 画面の上のほう（メニューなど）で押したときは、少し下にはじけさせて、舞い上がる場所をつくる
  tgHearts(
    Array.from({ length: n }, (_, i) => {
      const a = ((turn + (i * 360) / n + rnd(0, 24)) * Math.PI) / 180,
        d = rnd(22, 58);
      const dx = Math.cos(a) * d,
        dy = Math.sin(a) * d * 0.7 + low;
      const up = Math.max(24, Math.min(rnd(90, 160), y + dy - 12)); // 画面の外へは出ていかない
      // 並びの意味は src/config/inline.js の HEARTS_EARLY の説明と同じ（600＝長さ ms）。片方だけ変えない
      return [x, y, dx, dy, up, rnd(-16, 16), rnd(-22, 22), 600, 0, i % 3 ? 0 : rare].map(Math.round); // 回しすぎるとハートに見えないので、少し傾けるだけ
    }),
  );
}
function touchFeel() {
  addEventListener(
    'pointerdown',
    e => {
      const el = !e.button && pressable(e.target);
      if (!el) return;
      letGo();
      const to = 1 - Math.min(0.08, 10 / Math.max(el.offsetWidth, 1)); // 大きいものほど、少しだけ沈む
      if (el.matches(NAV)) el.classList.add('pressed');
      held = { el, to, a: el.animate({ scale: [1, to] }, { duration: 90, fill: 'forwards', easing: 'ease-out' }) };
    },
    { passive: true },
  );
  for (const t of ['pointerup', 'pointercancel', 'blur', 'pagehide']) addEventListener(t, letGo, { passive: true });
  addEventListener(
    'click',
    e => {
      const el = pressable(e.target);
      if (!el) return;
      if (e.detail) return burst(e.clientX, e.clientY);
      const r = el.getBoundingClientRect(); // キーボードで押したとき
      burst(r.left + Math.min(r.width / 2, 120), r.top + r.height / 2);
    },
    { capture: true },
  );
  // まとまり（アコーディオン）を開いたとき：中のカードが順番に出てくる
  document.addEventListener('click', e => {
    const d = e.target instanceof Element && e.target.closest('summary.acc-h')?.parentElement;
    if (!d || d.open) return;
    requestAnimationFrame(() => {
      if (!d.open) return;
      [...(d.querySelector('.acc-b > .grid') || d.querySelector('.acc-b')).children].slice(0, 8).forEach((c, i) =>
        c.animate(
          [
            { opacity: 0, transform: 'translateY(26px) scale(.96)' },
            { opacity: 1, transform: 'none' },
          ],
          { duration: 420, delay: i * 55, fill: 'backwards', easing: 'cubic-bezier(.2, 1.3, .4, 1)' },
        ),
      );
    });
  });
}

/* ---- 「一覧の先頭へ」：ボタンのボールが、画面の上へ飛んでいく ---- */
function kick() {
  document.addEventListener('click', e => {
    const ball = e.target instanceof Element && e.target.closest('.to-top')?.querySelector('.ball');
    if (!ball) return;
    const r = ball.getBoundingClientRect(),
      p = ball.cloneNode(true);
    p.classList.add('ball-fx');
    document.body.append(p);
    const at = (x, y, t, s = '1') => ({
      transform: `translate(${(r.left + x).toFixed(0)}px, ${(r.top + y).toFixed(0)}px) rotate(${t}deg) scale(${s})`,
    });
    p.animate(
      [
        { ...at(0, 0, 0), easing: 'ease-out' },
        { ...at(0, 5, 0, '1.15, .8'), offset: 0.14, easing: 'cubic-bezier(.2, .6, .5, 1)' },
        at(-Math.min(90, r.left * 0.3), -r.top - 40, -720, '1.5'),
      ],
      { duration: 800, fill: 'both' },
    )
      .finished.catch(() => {})
      .then(() => p.remove());
  });
}

/* ---- ページのいちばん下（フッターの下の余白）に着いたら、ボールが転がってお礼を言う。1日1回だけ ---- */
function thanks() {
  const box = document.querySelector('.bye'),
    KEY_BYE = 'tg:bye',
    day = new Date().toLocaleDateString('sv');
  const seen = () => {
    try {
      return localStorage.getItem(KEY_BYE) === day;
    } catch {
      return true;
    }
  }; // 覚えられない端末では、毎回出てしまうので出さない
  if (!box || seen()) return;
  const go = () => {
    const io = new IntersectionObserver(
      es => {
        if (!es.some(x => x.isIntersecting) || root.classList.contains('still')) return;
        io.disconnect();
        if (seen()) return; // 別のタブで見たあと
        try {
          localStorage.setItem(KEY_BYE, day);
        } catch {
          return;
        }
        box.classList.add('go');
        const w = box.offsetWidth,
          ms = Math.min(3200, 1400 + w * 1.4);
        box
          .querySelector('.ball')
          .animate(
            [
              { transform: 'translateX(-30px) rotate(0)' },
              { transform: `translateX(${w + 30}px) rotate(${Math.round(((w + 60) / 11) * 57.3)}deg)` },
            ],
            { duration: ms, easing: 'cubic-bezier(.3, .5, .6, 1)', fill: 'both' },
          );
        box
          .querySelector('span')
          .animate(
            [
              { opacity: 0, transform: 'translateY(6px)' },
              { opacity: 1, transform: 'none', offset: 0.1 },
              { opacity: 1, transform: 'none', offset: 0.9 },
              { opacity: 0, transform: 'none' },
            ],
            { duration: 5000, delay: ms * 0.45, fill: 'both' },
          )
          .finished.catch(() => {})
          .then(() => box.classList.remove('go'));
      },
      { threshold: 0.9 },
    );
    io.observe(box);
  };
  addEventListener('scroll', go, { once: true, passive: true }); // 短いページで、開いただけで出ないように
}

if (!still) {
  const tk = document.querySelector('.tk');
  if (tk) ticker(tk);
  touchFeel();
  kick();
  thanks();
}
