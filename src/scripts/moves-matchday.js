// 試合日モードの動き。形は src/components/Matchday.astro。場面を選ぶのは、ページに直接書いた MATCHDAY_EARLY の el.tgPick()（ここでは時間が来たら呼びなおすだけ）
import { makeFlipBoard } from '../lib/flipboard.js';
import { splitLeft, jstDate } from '../lib/nextmatch.js';
import { stillMode } from './play.js';
import { paper } from './paper.js';

export function setup(el) {
  const board = makeFlipBoard(document, el.querySelector('.fb')),
    fx = el.querySelector('[data-fx]');
  const tick = () => {
    const w = el.tgNow;
    // 日付が変わった・キックオフした：次の場面へ。場面が終わったときは、読んでいる途中で画面が動かないように、次に開いたときに消す
    if (w && !w.demo && Date.now() >= w.t) el.tgPick(true);
    if (el.tgNow?.k) board.set(splitLeft(el.tgNow.k - Date.now()));
  };
  tick();
  setInterval(tick, 1000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !el.tgNow?.demo) el.tgPick();
  });

  // 紙吹雪は、勝利の帯が見えたときに1日1回だけ（?mode=win の見本では毎回）
  const KEY = 'tg:win',
    today = () => jstDate(new Date());
  const seen = () => {
    try {
      return localStorage.getItem(KEY) === today();
    } catch {
      return true;
    }
  };
  if (el.dataset.mode === 'win' && !stillMode() && (el.tgNow?.demo || !seen())) {
    const io = new IntersectionObserver(
      es => {
        if (!es.some(e => e.isIntersecting)) return;
        io.disconnect();
        if (!el.tgNow?.demo) {
          try {
            localStorage.setItem(KEY, today());
          } catch {
            /* 覚えられなくても動く */
          }
        }
        paper(fx, 40);
        setTimeout(() => paper(fx, 30), 450);
      },
      { threshold: 0.6 },
    );
    io.observe(el);
  }
  return null;
}
