// 紙吹雪（ゴール・リプレイ）。小さな紙を transform と opacity だけで飛ばし、終わったら消す。色は CSS（.pp-〇）
export function paper(box, n = 26) {
  const { width: w, height: h } = box.getBoundingClientRect();
  for (let i = 0; i < n; i++) {
    const p = document.createElement('i');
    p.className = `pp pp-${i % 3}`;
    box.append(p);
    const x = w * (0.5 + (Math.random() - 0.5) * 0.2),
      y = h * 0.45;
    const dx = (Math.random() - 0.5) * Math.min(w, 620),
      up = h * (0.25 + Math.random() * 0.4),
      turn = (Math.random() - 0.5) * 900;
    const at = (a, b, r) => `translate(${a.toFixed(1)}px, ${b.toFixed(1)}px) rotate(${r.toFixed(0)}deg)`;
    p.animate(
      [
        { transform: at(x, y, 0), opacity: 1, easing: 'cubic-bezier(.1, .7, .3, 1)' },
        {
          transform: at(x + dx * 0.7, y - up, turn * 0.5),
          opacity: 1,
          offset: 0.35,
          easing: 'cubic-bezier(.5, 0, .9, .6)',
        },
        { transform: at(x + dx, h + 12, turn), opacity: 0 },
      ],
      { duration: 1300 + Math.random() * 600, fill: 'both' },
    ).finished.then(
      () => p.remove(),
      () => p.remove(),
    );
  }
}
export const sweep = box => box.replaceChildren();
