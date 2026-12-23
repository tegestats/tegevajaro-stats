// J2順位の推移（トップの src/components/RankChart.astro）で使う計算
/** 今季いちばん上の順位（同じ順位が何度もあるときは、いちばん新しい節） */
export const bestRank = rows => rows.reduce((b, r) => (!b || r.rank < b.rank || (r.rank === b.rank && r.round > b.round)) ? r : b, null);
