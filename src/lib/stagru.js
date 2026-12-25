// スタグル（スタジアムグルメ）のページの計算。データは src/data/stagru.csv・stagru_shops.csv（docs/stagru.md）
import { nameKeys, matchName } from './namesearch.js';

/** 大文字小文字・全角半角・空白・記号のゆれをそろえる */
const flat = s => String(s || '').normalize('NFKC').toLowerCase().replace(/[\s・'’.,、。！!&＆_\-–:：（）()]/g, '');

/** お店1つ分の検索キー：選手名と同じ（漢字・ひらがな・ローマ字。ローマ字は kana から）に、英字の店名と記事での書き方を足す */
export function shopKeys({ name, kana, alias }) {
  return { ...nameKeys({ name, kana: kana || '' }), flat: [name, ...String(alias || '').split('／')].map(flat).filter(Boolean) };
}

/** 打った文字が、そのお店に合うか */
export function matchShop(keys, query) {
  const q = String(query || '').trim();
  if (!q) return true;
  if (matchName(keys, q)) return true;
  const f = flat(q);
  return !!f && keys.flat.some(k => k.includes(f));
}

const md = d => { const [, m, dd] = d.split('-'); return `${Number(m)}/${Number(dd)}`; };

// クラブ公式サイトのお知らせ「スタジアムグルメ」の一覧。年を付けないと何も出ないので、
// ホームゲームがあった（または7日以内にある）いちばん新しい年にする（オフの1月に、空の一覧へ案内しないように）
export function stagruNewsUrl(homeDates, today) {
  const limit = new Date(Date.parse(`${today}T00:00:00Z`) + 7 * 864e5).toISOString().slice(0, 10);
  const last = homeDates.filter(d => d && d <= limit).sort().at(-1) || today;
  return `https://www.tegevajaro.com/news/categories/25?year=${last.slice(0, 4)}`;
}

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
    rows: g.rows.map(r => ({ shop: r.shop, item: r.item, first: r.first_note })),
  }));

  // お店ごと（よみの順。よみがわからないお店は最後に、名前の順で）
  const shops = shopRows.map(s => {
    const mine = dated.filter(r => r.shop_id === s.id).sort((a, b) => b.date.localeCompare(a.date));
    return { id: s.id, name: s.name, kana: s.kana, alias: s.names_in_news, count: mine.length, last: mine[0] ? md(mine[0].date) : '', item: mine.find(r => r.item)?.item || '' };
  }).sort((a, b) => (!a.kana - !b.kana) || (a.kana || a.name).localeCompare(b.kana || b.name, 'ja'));

  return { matches: games.length, games, shops };
}
