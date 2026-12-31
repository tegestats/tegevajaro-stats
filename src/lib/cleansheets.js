/**
 * GK のクリーンシート数（フル出場して、失点が0だった試合の数）を、名前 → 試合数 の Map で返す。
 * 選手名鑑・スタメン予想の選手えらび・ランキングの「守護神」が、どれも同じ数になるようにここで数える。
 * appearances：appearances.csv の行　goalsAll：goals_all.csv の行　isGK：名前 → GK かどうか
 */
export function cleanSheets(appearances, goalsAll, isGK) {
  const conceded = new Set(goalsAll.filter(g => g.team !== '宮崎').map(g => String(g.round)));
  const out = new Map();
  for (const a of appearances)
    if (isGK(a.name) && Number(a.minutes) >= 90 && !conceded.has(String(a.round)))
      out.set(a.name, (out.get(a.name) || 0) + 1);
  return out;
}
