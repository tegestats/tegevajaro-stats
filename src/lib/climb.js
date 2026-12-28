// 順位の山登り（トップの「J2順位の推移」）：第1節から今の節まで、線を描く速さの計算。ビルドとブラウザで共用
export const CLIMB_MS = 5000,
  PEAK_MS = 1000; // 線を描く時間と、今季の最高順位に着いて止まる時間

/** 今季いちばん上の順位（同じ順位が何度もあるときは、いちばん新しい節） */
export const bestRank = rows =>
  rows.reduce((b, r) => (!b || r.rank < b.rank || (r.rank === b.rank && r.round > b.round) ? r : b), null);

/**
 * t ミリ秒で、線のどこまで進んだか（0＝最初の節、n-1＝今の節。小数は節と節の間）。節の間かくは同じ速さで進み、peak 番目に着いたら少し止まる
 * @returns {{ total: number, peakAt: number, at: (t: number) => number }}
 */
export function climb(n, peak, run = CLIMB_MS, hold = PEAK_MS) {
  const step = run / (n - 1),
    peakAt = peak * step;
  return {
    total: run + hold,
    peakAt,
    at: t => Math.min(n - 1, Math.max(0, t <= peakAt ? t / step : Math.max(peak, (t - hold) / step))),
  };
}

/** 折れ線の上の場所と、はじめからそこまでの長さ。pts＝[x, y] の一覧 */
export function along(pts, k) {
  const i = Math.min(pts.length - 1, Math.floor(k)),
    f = k - i,
    a = pts[i],
    b = pts[i + 1] || a;
  let len = 0;
  for (let j = 1; j <= i; j++) len += Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][1] - pts[j - 1][1]);
  return {
    x: a[0] + (b[0] - a[0]) * f,
    y: a[1] + (b[1] - a[1]) * f,
    len: len + Math.hypot(b[0] - a[0], b[1] - a[1]) * f,
  };
}
