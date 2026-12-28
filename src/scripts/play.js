// 時間で進む動きの共通部品（ゴール・リプレイ、順位の山登り）。ボタン1つで「始める→スキップ→もう一度」
// ・連打しても壊れない：始めた直後（GUARD）の押しなおしは無視し、そのあとの1回は「最後まで飛ばす」
// ・「動きを減らす」設定のときは、動かさずに終わりの形にする
const GUARD = 700;
export const stillMode = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * @param {{ btn: HTMLElement, total: number, start: () => void, frame: (ms: number) => void, end: () => void }} o
 *   start＝はじめの形に戻す、frame＝経った時間の形にする、end＝終わりの形にする
 */
export function makePlayer({ btn, total, start, frame, end }) {
  let raf = 0,
    t0 = 0;
  const label = t => {
    btn.textContent = t;
  };
  const finish = () => {
    cancelAnimationFrame(raf);
    raf = 0;
    end();
    label('もう一度');
  };
  const tick = now => {
    const t = now - t0;
    if (t >= total) return finish();
    frame(Math.max(0, t));
    raf = requestAnimationFrame(tick);
  };
  return {
    press() {
      if (raf) {
        if (performance.now() - t0 > GUARD) finish();
        return;
      }
      start();
      if (stillMode()) return finish();
      label('スキップ');
      t0 = performance.now();
      raf = requestAnimationFrame(tick);
    },
  };
}
