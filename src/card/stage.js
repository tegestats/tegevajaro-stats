// 画面いっぱいの演出（あの人だ！・推し、おんなじ！・写真用）。押すまで次へ進まない。音は鳴らさない
// 「動きを減らす」設定・いつも動くものを止めているときは、動かさずに最後の画面だけ出す（build の2つめが null）
import { h } from './view.js';
const calm = () =>
  matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('still');
/** build(next, move)：中身を作る。cls：見た目のクラス（move を受け取る関数でもよい）。「次へ」で終わる */
export const stage = (build, cls = '') =>
  new Promise(done => {
    const move = calm()
      ? null
      : {
          wait: ms => new Promise(r => setTimeout(r, ms)),
          play: (e, frames, duration, easing) =>
            e.animate(frames, { duration, easing, fill: 'both' }).finished.catch(() => {}),
        };
    const d = h('dialog', { class: 'cd-stage ' + (typeof cls === 'function' ? cls(move) : cls) });
    d.append(...build(() => d.close(), move).filter(Boolean));
    d.addEventListener('close', () => {
      d.remove();
      done();
    });
    document.body.append(d);
    d.showModal();
    d.focus();
  });
