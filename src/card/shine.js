// カードの動き：登場・さわると傾いて光が流れる・タップするとシャツが回ってきらきらが飛ぶ。飾りだけで、情報は足さない
// 「動きを減らす」設定・「動きを止める」のときは何もしない（見た目はそのまま）
import { h, s, GLINT, HEART } from './view.js';
export const calm = () =>
  matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('still');
const COLORS = ['#E62E8B', '#FF8CC6', '#C3B1FF', '#8FDCFF', '#FFFFFF'],
  SPRING = 'cubic-bezier(.2, 1.5, .4, 1)';
const run = (e, frames, o) => e?.animate(frames, { fill: 'backwards', ...o });

/** シャツのうしろから、きらきらとハートが飛び出す */
function burst(el, n = 22) {
  const box = el.querySelector('.cdc-hero');
  if (!box) return;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.4,
      r = 100 + Math.random() * 120,
      size = 16 + Math.random() * 22,
      x = Math.cos(a) * r,
      y = Math.sin(a) * r * 0.8;
    const p = h(
      'span',
      { class: 'cdc-p', 'aria-hidden': 'true' },
      s(
        'svg',
        { viewBox: '0 0 100 100', width: size, height: size },
        s('path', { d: i % 3 ? GLINT : HEART, fill: COLORS[i % COLORS.length] }),
      ),
    );
    box.append(p);
    p.animate(
      [
        { transform: 'translate(-50%, -50%) scale(.2)', opacity: 1 },
        {
          transform: `translate(calc(-50% + ${x}px), calc(-50% + ${y}px)) scale(1.2) rotate(${x > 0 ? 120 : -120}deg)`,
          opacity: 1,
          offset: 0.55,
        },
        {
          transform: `translate(calc(-50% + ${x * 1.15}px), calc(-50% + ${y * 1.15 + 34}px)) scale(0) rotate(${x > 0 ? 200 : -200}deg)`,
          opacity: 0,
        },
      ],
      { duration: 900 + Math.random() * 500, easing: 'cubic-bezier(.15, .8, .3, 1)' },
    )
      .finished.catch(() => {})
      .then(() => p.remove());
  }
}
/** 数字が0から上がる */
function count(el, delay = 0) {
  for (const b of el.querySelectorAll('.cdc-stat b')) {
    const to = Number(b.dataset.n),
      t0 = performance.now() + delay,
      ms = 900;
    b.textContent = '0';
    const step = t => {
      const k = Math.min(1, Math.max(0, (t - t0) / ms));
      b.textContent = String(Math.round(to * (1 - (1 - k) ** 3)));
      if (k < 1 && b.isConnected) requestAnimationFrame(step);
      else b.textContent = String(to);
    };
    requestAnimationFrame(step);
  }
}
function arrive(el, delay) {
  const q = c => el.querySelector(c),
    at = ms => delay + ms;
  if (!delay)
    run(
      el,
      [
        { transform: 'perspective(900px) rotateY(-100deg) scale(.7)', opacity: 0 },
        { transform: 'perspective(900px) rotateY(14deg) scale(1.03)', opacity: 1, offset: 0.7 },
        { transform: 'perspective(900px) rotateY(0) scale(1)', opacity: 1 },
      ],
      { duration: 750, easing: 'ease-out' },
    );
  run(
    q('.cdc-shirt'),
    [
      { transform: 'translateY(-46px) scale(1.7) rotate(-8deg)', opacity: 0 },
      { transform: 'none', opacity: 1 },
    ],
    { delay: at(420), duration: 520, easing: SPRING },
  );
  run(q('.cdc-title'), [{ transform: 'scaleX(0)' }, { transform: 'none' }], {
    delay: at(820),
    duration: 420,
    easing: SPRING,
  });
  run(
    q('.cdc-name'),
    [
      { transform: 'scale(.5)', opacity: 0 },
      { transform: 'none', opacity: 1 },
    ],
    { delay: at(980), duration: 420, easing: SPRING },
  );
  el.querySelectorAll('.cdc-stat li').forEach((x, i) =>
    run(
      x,
      [
        { transform: 'translateY(16px) scale(.8)', opacity: 0 },
        { transform: 'none', opacity: 1 },
      ],
      { delay: at(1120 + i * 110), duration: 380, easing: SPRING },
    ),
  );
  count(el, at(1120));
  setTimeout(() => {
    if (el.isConnected) burst(el, 26);
  }, at(720));
}
/** タップ：シャツ（ない人は名前）がくるっと1回転して、きらきら */
function cheer(el) {
  if (el.dataset.busy) return;
  el.dataset.busy = '1';
  setTimeout(() => {
    delete el.dataset.busy;
  }, 900);
  run(
    el.querySelector('.cdc-shirt') || el.querySelector('.cdc-name'),
    [
      { transform: 'none' },
      { transform: 'translateY(-16px) rotateY(180deg) scale(1.14)', offset: 0.45 },
      { transform: 'rotateY(360deg)' },
    ],
    { duration: 850, easing: 'cubic-bezier(.3, .7, .3, 1)' },
  );
  run(el.querySelector('.cdc-title'), [{ transform: 'none' }, { transform: 'scale(1.1)' }, { transform: 'none' }], {
    delay: 160,
    duration: 380,
  });
  count(el);
  burst(el);
}
const tilt = (el, x, y) => {
  const p = el.style;
  p.setProperty('--ry', `${x * 18}deg`);
  p.setProperty('--rx', `${-y * 12}deg`);
  p.setProperty('--hx', `${x * 150}px`);
  p.setProperty('--gx', `${(x + 0.5) * 100}%`);
  p.setProperty('--gy', `${(y + 0.5) * 100}%`);
};

// ---- スマホの傾き ----
// 持っている角度を「まっすぐ」とみなし、そこからの傾きだけでカードを動かす。まっすぐは、持ち方に合わせてゆっくりなじむ。値は動きに使うだけで、残さない・送らない
const RAD = Math.PI / 180,
  half = v => Math.max(-0.5, Math.min(0.5, v / 30)),
  turn = d => ((d + 540) % 360) - 180;
let rest = null,
  goal = [0, 0],
  now = [0, 0],
  frame = 0,
  listening = false,
  asked = false,
  felt = false;
/** 傾き（度）：[左右, 前後]。重力の向きから出すので、スマホを立てて持っても急に飛ばない */
export const lean = (beta, gamma) => {
  const b = beta * RAD,
    g = gamma * RAD;
  return [
    Math.asin(Math.max(-1, Math.min(1, Math.cos(b) * Math.sin(g)))) / RAD,
    Math.atan2(Math.sin(b), Math.cos(b) * Math.cos(g)) / RAD,
  ];
};
const cards = () => [...document.querySelectorAll('.cdc-live:not(.cd-under)')];
function follow() {
  frame = 0;
  if (calm()) {
    level();
    return;
  }
  now = now.map((v, i) => v + (goal[i] - v) * 0.16);
  for (const e of cards())
    if (!e.classList.contains('cdc-on')) {
      e.classList.add('cdc-tilt');
      tilt(e, now[0], now[1]);
      e.style.setProperty('--go', Math.min(0.9, Math.hypot(...now) * 2).toFixed(2));
    } // 指でさわっているあいだは、指のほうに合わせる
  if (now.some((v, i) => Math.abs(goal[i] - v) > 0.002)) frame = requestAnimationFrame(follow);
}
function level() {
  rest = null;
  goal = [0, 0];
  now = [0, 0];
  document.querySelectorAll('.cdc-tilt').forEach(e => {
    e.classList.remove('cdc-tilt');
    tilt(e, 0, 0);
  });
}
function onLean(e) {
  if (e.beta === null || e.gamma === null) return; // センサーのないパソコンなど
  felt = true;
  if (calm() || (screen.orientation?.angle ?? 0) !== 0) {
    if (rest) level();
    return;
  } // 横向きのときは動かさない
  const at = lean(e.beta, e.gamma);
  rest ??= at;
  const d = at.map((v, i) => turn(v - rest[i]));
  rest = rest.map((v, i) => v + d[i] * 0.004);
  goal = d.map(half);
  if (!frame) frame = requestAnimationFrame(follow);
}
const listen = () => {
  removeEventListener('deviceorientation', onLean);
  addEventListener('deviceorientation', onLean);
  if (listening) return;
  listening = true;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) level();
  });
};
const touch = () => matchMedia('(pointer: coarse)').matches;
/** iPhone は、押したときに1回だけ許可を聞く決まり。もう傾きが届いているときは聞かない。断られたら、このタブではもう聞かない */
function askLean() {
  const D = window.DeviceOrientationEvent;
  if (asked || felt || calm() || !touch() || typeof D?.requestPermission !== 'function') return;
  asked = true;
  try {
    if (sessionStorage.getItem('tg:lean') === 'no') return;
  } catch {
    /* 記録できない画面では、開くたびに聞く */
  }
  D.requestPermission()
    .then(r => {
      if (r === 'granted') listen();
      else
        try {
          sessionStorage.setItem('tg:lean', 'no');
        } catch {
          /* 同上 */
        }
    })
    .catch(() => {});
}
/** 先に受け取り始める。許可のいらないスマホ（Android など）はこれだけで動き、iPhone は許可するまで何も届かない */
const startLean = () => {
  if (window.DeviceOrientationEvent && touch()) listen();
};

let watching = false;
/** スクロールに合わせて、カードの虹色が流れる（スマホでも光って見えるように） */
function watch() {
  if (watching) return;
  watching = true;
  startLean();
  let q = 0;
  addEventListener(
    'scroll',
    () => {
      if (!q)
        q = requestAnimationFrame(() => {
          q = 0;
          if (!calm())
            document
              .querySelectorAll('.cdc-live:not(.cdc-tilt)')
              .forEach(e => e.style.setProperty('--hx', `${(e.getBoundingClientRect().top * 0.6).toFixed(0)}px`));
        });
    },
    { passive: true },
  );
}
/** カードを動くようにする。tap：タップしたときにすること（ないときは、シャツか名前が回る）。enter：登場の動きもつける。delay：入場の幕が開くまで待つ時間 */
export function alive(el, { enter = false, delay = 0, tap = null } = {}) {
  el.classList.add('cdc-live');
  watch();
  el.addEventListener('pointermove', e => {
    if (calm()) return;
    const r = el.getBoundingClientRect();
    el.classList.add('cdc-on');
    tilt(el, (e.clientX - r.left) / r.width - 0.5, (e.clientY - r.top) / r.height - 0.5);
  });
  for (const n of ['pointerleave', 'pointercancel', 'pointerup'])
    el.addEventListener(n, e => {
      if (n === 'pointerup' && e.pointerType === 'mouse') return;
      el.classList.remove('cdc-on');
      tilt(el, 0, 0);
    });
  el.addEventListener('click', () => {
    askLean();
    if (tap) tap();
    else if (!calm()) cheer(el);
  });
  if (enter)
    setTimeout(() => {
      el.classList.remove('cdc-in');
      el.querySelector('.cdc-enter')?.remove();
    }, 2600); // 入場の幕は1回だけ
  if (enter && !calm()) {
    let n = 0;
    const go = () => {
      if (el.isConnected) arrive(el, delay);
      else if (n++ < 30) requestAnimationFrame(go);
    };
    queueMicrotask(go);
  }
  return el;
}

// カードを裏返す：横から見て細くなったところで中身を入れかえる（turnOut → 入れかえ → turnIn）
let turning = null;
export const turnOut = box => {
  if (calm()) return Promise.resolve();
  return (turning ??= box
    .animate(
      [
        { transform: 'perspective(1000px) rotateY(0) scale(1)' },
        { transform: 'perspective(1000px) rotateY(90deg) scale(1.06)' },
      ],
      { duration: 240, easing: 'ease-in' },
    )
    .finished.catch(() => {})
    .then(() => {
      turning = null;
    }));
};
/** front：表にもどったときのカード（きらきらを飛ばす） */
export function turnIn(box, front = null) {
  if (calm()) return;
  box.animate(
    [
      { transform: 'perspective(1000px) rotateY(-90deg) scale(1.06)' },
      { transform: 'perspective(1000px) rotateY(10deg) scale(1.02)', offset: 0.7 },
      { transform: 'perspective(1000px) rotateY(0) scale(1)' },
    ],
    { duration: 440, easing: 'ease-out' },
  );
  if (front)
    setTimeout(() => {
      if (front.isConnected) burst(front, 18);
    }, 260);
}
