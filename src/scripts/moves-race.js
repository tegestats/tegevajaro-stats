// 早送りレースの動き。形は src/components/Race.astro、節ごとの順位は src/lib/race.js
import { raceAt } from '../lib/race.js';
import { makePlayer } from './play.js';

const RUN = 8800, HOLD = 1200;   // 節ごとに動かす時間と、最後の形を見せておく時間（あわせて約10秒）

export function setup(el) {
  const data = JSON.parse(el.querySelector('[data-race]').textContent);
  const stage = el.querySelector('[data-stage]'), list = el.querySelector('ol.rank:not([data-stage])'), rd = el.querySelector('[data-rd]');
  const frames = data.rounds.map((_, k) => raceAt(data, k)), max = frames.at(-1)[0].n;
  const mk = (cls, ...kids) => { const s = document.createElement('span'); s.className = cls; s.append(...kids); return s; };
  // 行は人ごとに1つ。場所（上下）と棒の長さは transform、出入りは opacity で動かす
  const rows = data.names.map((name, i) => {
    const fill = mk('race-fill'), rk = mk('rk'), num = mk('race-v'), fin = mk('race-f', data.fin[i]), li = document.createElement('li');
    li.append(mk('race-track', fill), rk, mk('nm', name), mk('dv', num, fin));
    // 背番号：今のランキングの行と同じ場所に同じ大きさで（最後にぴったり重なるように）
    if (data.nos) {
      const s = mk('pno');
      if (data.nos[i]) { const im = document.createElement('img'); im.src = `/chars/numbers-s/${data.nos[i]}.png`; im.width = im.height = 26; im.alt = ''; s.append(im); }
      li.insertBefore(s, li.lastChild);
    }
    stage.append(li);
    return { li, fill, rk, num, slot: data.top };
  });
  let at = -1, ys = [];
  const put = (n, t) => { if (n.textContent !== t) n.textContent = t; };
  const draw = k => {
    at = k;
    const now = new Map((frames[k] || []).map((x, s) => [x.i, { ...x, s }]));
    rows.forEach((r, i) => {
      const x = now.get(i);
      r.li.classList.toggle('in', !!x);
      r.li.classList.toggle('r1', x?.rank === 1);
      r.li.style.transform = `translateY(${ys[x ? x.s : data.top]}px)`;
      r.fill.style.transform = `translateX(${x ? (x.n / max * 100 - 100).toFixed(2) : -100}%)`;
      if (x) { put(r.rk, String(x.rank)); put(r.num, `${x.n}${data.unit}`); }
    });
    if (k >= 0) put(rd, `第${data.rounds[k]}節`);
    stage.classList.toggle('last', k === frames.length - 1);
  };
  const back = () => { stage.hidden = true; list.classList.remove('is-off'); put(rd, `第${data.rounds.at(-1)}節`); };

  return makePlayer({
    btn: el.querySelector('[data-move-go]'), total: RUN + HOLD,
    start() {
      // 今のランキングの行の場所をそのまま使う（最後にぴったり重なるように）
      ys = [...list.children].slice(0, data.top).map(li => li.offsetTop);
      while (ys.length <= data.top) ys.push((ys.at(-1) || 0) + 40);
      stage.classList.remove('go'); stage.hidden = false; list.classList.add('is-off');
      draw(-1); put(rd, `第${data.rounds[0]}節`);
      void stage.offsetHeight;
      stage.classList.add('go');
    },
    frame(t) { const k = Math.min(frames.length - 1, Math.floor(t / RUN * frames.length)); if (k !== at) draw(k); },
    end: back,
  });
}
