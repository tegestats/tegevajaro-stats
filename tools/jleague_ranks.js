// Ｊリーグ公式の選手スタッツ（J2）の1ページから、宮崎の選手と順位を取り出す（ブラウザの開発者ツールで、各ページを開いて実行）
//   https://www.jleague.jp/j2/stats/player/2026-27/<score|assist|clean_sheet|intercept_count|duels_won|air_battle_win_count>/search-list/
// 出てきた players を src/data/league_ranks.json のそのランキングに貼る。updated はページの「更新日」、upto はそのとき反映ずみの節
// 順位はＪリーグ公式と同じ数え方（同じ数なら同じ順位。上位50人のうち、自分より数が多い人の数＋1）
(() => {
  const t = document.querySelector('main').innerText;
  const a = t.indexOf('成績'),
    b = t.indexOf('もっと見る', a);
  const L = t
    .slice(a + 2, b)
    .split('\n')
    .map(s => s.trim())
    .filter(Boolean);
  const E = [];
  for (let i = 0; i < L.length; i++) {
    if (/^(GK|DF|MF|FW) \d+$/.test(L[i])) {
      E.push({ name: L[i + 1], club: L[i + 2], value: Number(L[i + 3]) });
      i += 3;
    }
  }
  E.forEach(e => (e.rank = 1 + E.filter(x => x.value > e.value).length));
  return JSON.stringify({
    updated: (t.match(/更新日[:：]\s*([\d/ :]+)/) || [])[1],
    players: E.filter(e => e.club === '宮崎').map(({ name, rank, value }) => ({ name, rank, value })),
  });
})();
