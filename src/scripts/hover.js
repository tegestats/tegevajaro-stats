// マウスを乗せたときの動きのうち、CSS だけではできない2つ（ほかは src/styles/hover.css）
// ・カード：マウスのあるほうへ、ほんの少し傾く
// ・ピンクのボタン：小さなサッカーボールが、ボタンの上をぽーんと1回飛びこえる
// マウスのある端末だけ。「動きを減らす」設定では何もしない
import { BALL_SVG } from '../config/art.js';

const CARD = '.card.rec, .share, .card.hl-game, .osh-dest, .card.fact';
const GOAL = '.ask-btn, .play-btn, .postbtn:not(.xbtn), .ys-go, .spot-send, .btn-main, .hl-play, .fx-cal-btn';
const FLAT = 'perspective(900px) rotateX(0deg) rotateY(0deg)';
const at = (e, sel) => (e.target instanceof Element ? e.target.closest(sel) : null);

/* ---- カードの傾き ---- */
// スクロールで出てくる動き（.reveal）が transform を使うので、上から重ねる（element.animate）。離れたら平らに戻して外す
let card = null,
  last = null,
  frame = 0;
const lean = (el, transform, duration) => el.animate({ transform }, { duration, fill: 'forwards', easing: 'ease-out' });
function level() {
  if (!card) return;
  const el = card,
    a = last;
  card = last = null;
  cancelAnimationFrame(frame);
  if (!a) return;
  const back = lean(el, FLAT, 260);
  back.finished
    .then(() => {
      a.cancel();
      back.cancel();
    })
    .catch(() => {});
}
function follow(e) {
  const el = at(e, CARD);
  if (el !== card) {
    level();
    card = el;
  }
  if (!el || e.buttons) return;
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(() => {
    const r = el.getBoundingClientRect();
    if (r.height > innerHeight) return; // 全部開いた長いカードは傾けない（文字が読みにくくなる）
    const px = Math.max(-0.5, Math.min(0.5, (e.clientX - r.left) / r.width - 0.5)),
      py = Math.max(-0.5, Math.min(0.5, (e.clientY - r.top) / r.height - 0.5));
    const deg = Math.min(6, 1500 / Math.max(r.width, r.height)); // 大きいカードほど、ひかえめに
    last = lean(
      el,
      `perspective(900px) rotateX(${(-py * deg).toFixed(2)}deg) rotateY(${(px * deg).toFixed(2)}deg)`,
      160,
    );
  });
}

/* ---- ボタンを飛びこえるボール ---- */
let over = null,
  wait = 0,
  flying = false;
function hop(btn) {
  if (flying || !btn.isConnected || btn.disabled) return;
  const r = btn.getBoundingClientRect(),
    ball = document.createElement('span');
  const w = Math.min(r.width, 220),
    x = r.left + (r.width - w) / 2,
    up = Math.min(30, r.top - 10); // 横に長いボタンでは、まん中のあたりだけ
  if (!r.width || up < 8) return;
  flying = true;
  ball.className = 'ball ball-hop';
  ball.setAttribute('aria-hidden', 'true');
  ball.innerHTML = BALL_SVG;
  document.body.append(ball);
  const p = (k, y, o, s = 1) => ({
    transform: `translate(${(x + w * k).toFixed(0)}px, ${(r.top - y).toFixed(0)}px) rotate(${Math.round(k * 540)}deg) scale(${s})`,
    opacity: o,
  });
  // 左の角から上がって、まん中で1回はずみ、右へ抜ける
  ball
    .animate(
      [
        { ...p(0, 0, 0, 0.4), easing: 'ease-out' },
        { ...p(0.25, up, 1), offset: 0.28, easing: 'ease-in' },
        { ...p(0.5, 7, 1), offset: 0.52, easing: 'ease-out' },
        { ...p(0.75, up * 0.6, 1), offset: 0.75, easing: 'ease-in' },
        p(1, 0, 0, 0.6),
      ],
      { duration: 850, fill: 'both' },
    )
    .finished.catch(() => {})
    .then(() => {
      ball.remove();
      flying = false;
    });
}
function enter(e) {
  const btn = at(e, GOAL);
  if (btn === over) return;
  over = btn;
  clearTimeout(wait);
  if (btn) wait = setTimeout(() => hop(btn), 90); // 通りすぎただけのときは飛ばさない
}

if (
  matchMedia('(hover: hover) and (pointer: fine)').matches &&
  !matchMedia('(prefers-reduced-motion: reduce)').matches
) {
  const mouse = f => e => {
    if (e.pointerType === 'mouse') f(e);
  };
  addEventListener('pointermove', mouse(follow), { passive: true });
  addEventListener('pointerover', mouse(enter), { passive: true });
  document.documentElement.addEventListener('pointerleave', () => {
    level();
    over = null;
    clearTimeout(wait);
  });
  // スクロールで動いたカード・押したボタンには残さない
  addEventListener(
    'scroll',
    () => {
      level();
      clearTimeout(wait);
    },
    { passive: true },
  );
  addEventListener('pointerdown', () => clearTimeout(wait), { passive: true });
}
