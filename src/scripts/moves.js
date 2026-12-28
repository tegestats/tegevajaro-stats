// 「ワクワクする動き」の入口（ゴール・リプレイなど）。動きのプログラムは、その場所が画面に近づいてから読み込む
// 使い方：動かす場所に data-move="名前"、始めるボタンに data-move-go。中身は LOAD のファイルが setup(el) で { press } を返す
const LOAD = {
  replay: () => import('./moves-replay.js'),
  climb: () => import('./moves-climb.js'),
  matchday: () => import('./moves-matchday.js'),
  koe: () => import('./moves-koe.js'),
};

for (const el of document.querySelectorAll('[data-move]')) {
  let ready = null;
  const load = () =>
    (ready ||= LOAD[el.dataset.move]()
      .then(m => m.setup(el))
      .catch(() => {
        ready = null;
      }));
  // 読み込む前に押されても、読み込めしだい始める
  el.querySelector('[data-move-go]')?.addEventListener('click', e => {
    load().then(m => m?.press(e));
  });
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(
      es => {
        if (es.some(e => e.isIntersecting)) {
          io.disconnect();
          load();
        }
      },
      { rootMargin: '300px' },
    );
    io.observe(el);
  }
}
