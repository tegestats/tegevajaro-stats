// ゴール・リプレイの動き。形は src/components/Replay.astro、時間の割りふりは src/lib/replay.js
import { schedule, goalCall, winCall } from '../lib/replay.js';
import { makePlayer } from './play.js';
import { paper, sweep } from './paper.js';

export function setup(el) {
  const goals = JSON.parse(el.querySelector('[data-goals]').textContent);
  const $ = s => el.querySelector(s);
  const line = $('[data-line]'),
    min = $('[data-min]'),
    gf = $('[data-gf]'),
    ga = $('[data-ga]'),
    cap = $('[data-cap]'),
    fx = $('[data-fx]');
  const balls = [...el.querySelectorAll('[data-ball]')],
    rows = goals.map((g, i) => el.querySelector(`[data-row="${i}"]`));
  const s = schedule(goals),
    last = goals[goals.length - 1];
  let shown = 0,
    sec = -1;
  const put = (node, text) => {
    if (node.textContent !== text) node.textContent = text;
  };
  const clock = m => {
    line.style.transform = `scaleX(${(m / 90).toFixed(4)})`;
    if (Math.floor(m) !== sec) {
      sec = Math.floor(m);
      put(min, `${sec}分`);
    }
  };
  const show = (g, i) => {
    balls[i].classList.add('on');
    rows[i]?.classList.add('on');
    put(gf, String(g.gf));
    put(ga, String(g.ga));
  };

  return makePlayer({
    btn: $('[data-move-go]'),
    total: s.total,
    start() {
      shown = 0;
      sweep(fx);
      el.classList.remove('done');
      el.classList.add('live');
      for (const x of [...balls, ...rows]) x?.classList.remove('on');
      put(gf, '0');
      put(ga, '0');
      put(cap, 'キックオフ！');
      clock(0);
    },
    frame(t) {
      clock(s.clock(t));
      while (shown < goals.length && t >= s.at[shown]) {
        const g = goals[shown];
        show(g, shown);
        shown++;
        // 相手の得点は、点と小さな印だけ（言葉も紙吹雪も出さない）
        if (g.us) {
          put(cap, goalCall(g));
          paper(fx);
        }
      }
    },
    end() {
      goals.forEach(show);
      shown = goals.length;
      clock(90);
      put(cap, winCall(last.gf, last.ga));
      el.classList.remove('live');
      el.classList.add('done');
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) paper(fx, 36);
    },
  });
}
