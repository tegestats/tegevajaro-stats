// 流れる帯（src/components/Ticker.astro）に出す記録を選ぶ：いろいろなランキングの1位を、日ごとに入れかえて n 個
// 1位が1人（1組）の記録だけを使う（何人も並ぶと、流れる帯では読みきれないため）
/**
 * @param {{ kind: string, id: string, label: string, big: string, icon: string, top?: { rank: number }[] }[]} items getShareables() の一覧
 * @param {number} day 日ごとに変わる数（src/lib/cheers.js の dayNo）
 */
export function tickerItems(items, day, n = 12) {
  const one = items.filter(s => s.kind === 'r' && (s.top || []).filter(r => r.rank === 1).length === 1);
  if (one.length <= n) return one;
  // 同じジャンルが続かないように、とびとびに取る
  const step = Math.floor(one.length / n);
  return Array.from({ length: n }, (_, i) => one[(day + i * step) % one.length]);
}
