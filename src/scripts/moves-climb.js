// 順位の山登りの動き。形は src/components/RankChart.astro、進み方は src/lib/climb.js
// 線は stroke-dashoffset で描き（ここだけ例外）、丸い印は transform、点は opacity だけ
import { climb, along } from '../lib/climb.js';
import { makePlayer } from './play.js';

export function setup(el) {
  const plot = el.querySelector('.rc-plot'),
    rd = el.querySelector('[data-rd]'),
    peak = el.querySelector('[data-peak]');
  // 3つのグラフ（幅ちがい）を同じように進める。途中で画面の向きが変わっても続くように
  const svgs = [...el.querySelectorAll('.rc-svg')].map(svg => {
    const pt = [...svg.querySelectorAll('.rc-pt')],
      pts = pt.map(c => [Number(c.getAttribute('cx')), Number(c.getAttribute('cy'))]);
    return {
      svg,
      pt,
      pts,
      line: svg.querySelector('.rc-line'),
      dot: svg.querySelector('.rc-dot'),
      len: along(pts, pts.length - 1).len,
    };
  });
  const labels = [...svgs[0].svg.querySelectorAll('.rc-hit')].map(h => h.dataset.t),
    n = labels.length;
  const top = Number(el.dataset.best),
    c = climb(n, top); // top：最高順位の節が何番目か（0から）。順位の数字ではない
  let at = -1,
    hopped = false;
  const draw = k => {
    for (const s of svgs) {
      const p = along(s.pts, k);
      s.line.style.strokeDashoffset = (s.len - p.len).toFixed(1);
      s.dot.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
    }
    const i = Math.floor(k + 1e-6);
    if (i === at) return;
    at = i;
    rd.textContent = labels[i];
    for (const s of svgs) s.pt.forEach((x, j) => x.classList.toggle('in', j <= i));
  };
  const hop = () => {
    hopped = true;
    const s = svgs.find(x => x.svg.getClientRects().length);
    if (!s) return;
    // 「最高〇位！」は、印の右に（場所がなければ左に）出す。描いた線にも、はねる印にも重ならないように
    const b = plot.getBoundingClientRect(),
      r = s.pt[top].getBoundingClientRect(),
      x = r.left + r.width / 2 - b.left,
      y = r.top + r.height / 2 - b.top;
    peak.hidden = false;
    const w = peak.offsetWidth;
    peak.style.left = `${x + 16 + w <= b.width ? x + 16 : Math.max(0, x - 16 - w)}px`;
    peak.style.top = `${y - peak.offsetHeight / 2}px`;
    for (const v of svgs) v.dot.classList.add('hop');
  };
  const reset = () => {
    hopped = false;
    peak.hidden = true;
    for (const s of svgs) s.dot.classList.remove('hop');
  };

  return makePlayer({
    btn: el.querySelector('[data-move-go]'),
    total: c.total,
    start() {
      reset();
      at = -1;
      for (const s of svgs) s.line.style.strokeDasharray = `${s.len.toFixed(1)} ${(s.len + 10).toFixed(1)}`;
      el.classList.add('live');
      draw(0);
    },
    frame(t) {
      draw(c.at(t));
      if (!hopped && t >= c.peakAt) hop();
    },
    end() {
      reset();
      el.classList.remove('live');
      for (const s of svgs) {
        s.line.style.strokeDasharray = s.line.style.strokeDashoffset = '';
        s.pt.forEach(x => x.classList.remove('in'));
      }
    },
  });
}
