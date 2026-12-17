// スタグル（スタジアムグルメ）のページの計算。データは src/data/stagru.csv・stagru_shops.csv（docs/stagru.md）

/** 検索用：全角半角・カタカナひらがな・大文字小文字・空白のゆれをそろえる（ビルドとブラウザで共用） */
export const stagruKey = s => String(s || '').normalize('NFKC').toLowerCase()
  .replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60)).replace(/[\s・'’.,、。！!]/g, '');

/** 「1,200円」「500～600円」「¥500」→ はじめの金額（数字）。読めなければ null */
export function yen(price) {
  const m = String(price || '').normalize('NFKC').replace(/,/g, '').match(/(\d{2,5})/);
  return m ? Number(m[1]) : null;
}

const md = d => { const [, m, dd] = d.split('-'); return `${Number(m)}/${Number(dd)}`; };

export function stagruData(rows, shopRows) {
  const dated = rows.filter(r => r.date);
  // 試合ごと（新しい順）
  const byGame = new Map();
  for (const r of dated) {
    if (!byGame.has(r.date)) byGame.set(r.date, { date: r.date, opponent: r.opponent, competition: r.competition, rows: [] });
    byGame.get(r.date).rows.push(r);
  }
  const games = [...byGame.values()].sort((a, b) => b.date.localeCompare(a.date)).map(g => ({
    ...g,
    label: `${md(g.date)} ${g.opponent}戦${/J2|百年構想リーグ$/.test(g.competition) ? '' : `（${g.competition.replace(/百年構想リーグ /, '')}）`}`,
    rows: g.rows.map(r => ({ shop: r.shop, item: r.item, price: r.price, first: r.first_note })),
  }));
  const matches = games.length;

  // お店ごと
  const shops = shopRows.map(s => {
    const mine = dated.filter(r => r.shop_id === s.id).sort((a, b) => b.date.localeCompare(a.date));
    const item = mine.find(r => r.item)?.item || '';
    return { id: s.id, name: s.name, count: mine.length, first: s.first_2026 ? md(s.first_2026) : '', firstDate: s.first_2026, last: mine[0] ? md(mine[0].date) : '', item, in2025: s.in_2025_list === '1',
      q: stagruKey([s.name, s.names_in_news, ...new Set(mine.map(r => r.item))].join(' ')) };
  });

  // ランキング
  const rk = (list, val) => {
    let prev = null, rank = 0;
    return list.map((x, i) => { const v = val(x); if (v !== prev) { rank = i + 1; prev = v; } return { ...x, rank }; });
  };
  const top = shops.filter(s => s.count > 0).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ja'));
  const kaikin = rk(top, s => s.count).filter(x => x.rank <= 10)
    .map(s => ({ rank: s.rank, shop: s.name, item: '', value: `${s.count}回`, w: Math.round(s.count / matches * 100) }));

  // おすすめメニューの値段。1店1つ（お手ごろはそのお店でいちばん安いもの、ごちそうはいちばん高いもの）
  const priced = dated.map(r => ({ id: r.shop_id, shop: r.shop, item: r.item, v: yen(r.price) })).filter(m => m.v != null && m.item);
  const perShop = better => {
    const m = new Map();
    for (const x of priced) if (!m.has(x.id) || better(x.v, m.get(x.id).v)) m.set(x.id, x);
    return [...m.values()];
  };
  const cheap = rk(perShop((a, b) => a < b).sort((a, b) => a.v - b.v || a.shop.localeCompare(b.shop, 'ja')), m => m.v).filter(x => x.rank <= 5);
  const dearAll = perShop((a, b) => a > b).sort((a, b) => b.v - a.v || a.shop.localeCompare(b.shop, 'ja'));
  const max = dearAll[0]?.v || 1;
  const dear = rk(dearAll, m => m.v).filter(x => x.rank <= 5);
  const priceRow = m => ({ rank: m.rank, shop: m.shop, item: m.item, value: `${m.v.toLocaleString('ja-JP')}円`, w: Math.round(m.v / max * 100) });

  const ranks = [
    { title: 'いちごの皆勤王', note: `記事が出たホームゲーム${matches}試合のうち、出店した回数。`, rows: kaikin },
    { title: 'ワンコインでおつり王', note: '記事に値段が出ているおすすめメニューのうち、お手ごろな順。', rows: cheap.map(priceRow) },
    { title: 'ごちそう奮発王', note: '記事に値段が出ているおすすめメニューのうち、お値段が高い順。', rows: dear.map(priceRow) },
  ];

  // 2026/27 シーズンからの新顔：2025 の一覧にも、百年構想リーグの記事にも名前がない
  const pre = new Set(dated.filter(r => r.season !== '2026/27').map(r => r.shop_id));
  const newFaces = shops.filter(s => s.count > 0 && !s.in2025 && !pre.has(s.id))
    .sort((a, b) => a.firstDate.localeCompare(b.firstDate) || b.count - a.count || a.name.localeCompare(b.name, 'ja'));

  const list = [...shops].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ja'));
  return { matches, games, ranks, newFaces, shops: list };
}
