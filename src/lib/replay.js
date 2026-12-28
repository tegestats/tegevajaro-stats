// ゴール・リプレイ（トップ）：直近で勝った試合を、90分→約7秒で再現するための計算。ビルドとブラウザで共用
// データは matches.csv と goals_all.csv だけ（試合を更新すれば、次のビルドで自動で入れ替わる）
export const REPLAY_MS = 7000;

/** 「後半45+4分」→ 時間の線の上の位置（0〜90分）と、並べる順番。前半の追加時間は45分、後半の追加時間は90分の場所に置く */
export function goalAt(time) {
  const m = String(time || '').match(/^(前半|後半)(\d+)(?:\+(\d+))?分$/);
  if (!m) return null;
  // 「後半48分」のように、追加時間を足した書き方もある
  const half = m[1] === '後半' ? 1 : 0,
    n = Number(m[2]) + Number(m[3] || 0);
  return { min: half * 45 + Math.min(45, n), order: half * 1000 + n };
}

/** 直近で勝った試合。得点の記録がスコアと合わない試合（まだ入力の途中など）は使わない（まちがったスコアを出さない） */
export function replayMatch({ matches, goals }) {
  const wins = matches
    .filter(m => m.result === '勝')
    .sort((a, b) => b.date.localeCompare(a.date) || Number(b.round) - Number(a.round));
  for (const m of wins) {
    const gs = goals
      .filter(g => String(g.round) === String(m.round))
      .map(g => ({
        ...goalAt(g.time),
        time: g.time,
        us: g.team === '宮崎',
        og: g.scorer === 'オウンゴール',
        scorer: g.scorer,
      }));
    if (gs.some(g => g.min === undefined)) continue;
    if (gs.filter(g => g.us).length !== Number(m.gf) || gs.filter(g => !g.us).length !== Number(m.ga)) continue;
    let gf = 0,
      ga = 0;
    const list = gs
      .sort((a, b) => a.order - b.order)
      .map(g => ({
        min: g.min,
        time: g.time,
        us: g.us,
        og: g.og,
        scorer: g.og || !g.us ? '' : g.scorer,
        gf: g.us ? ++gf : gf,
        ga: g.us ? ga : ++ga,
      }));
    return { match: m, goals: list };
  }
  return null;
}

/** テゲバの得点のときに出す言葉 */
export const goalCall = g => (g.og ? 'オウンゴールで得点！' : `${g.scorer} ゴール！`);
export const winCall = (gf, ga) => `${gf}-${ga} で勝利！`;

/**
 * 何ミリ秒でどのゴールを出すか。ゴールの瞬間は時計を少し止める（続けて決まっても1つずつ見えるように）。
 * 止める時間も入れて、全体でちょうど total になる
 */
export function schedule(goals, total = REPLAY_MS) {
  const want = goals.map(g => (g.us ? 700 : 250)),
    sum = want.reduce((a, b) => a + b, 0);
  const k = sum > total * 0.45 ? (total * 0.45) / sum : 1,
    hold = want.map(w => w * k);
  const run = total - hold.reduce((a, b) => a + b, 0);
  let held = 0;
  const at = goals.map((g, i) => {
    const t = (run * g.min) / 90 + held;
    held += hold[i];
    return t;
  });
  /** t ミリ秒の時計（0〜90分） */
  const clock = t => {
    let h = 0;
    for (let i = 0; i < at.length && t > at[i]; i++) h += Math.min(hold[i], t - at[i]);
    return Math.min(90, Math.max(0, ((t - h) / run) * 90));
  };
  return { at, clock, total };
}
