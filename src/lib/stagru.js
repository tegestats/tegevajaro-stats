// スタグル（スタジアムグルメ）のページの計算。データは src/data/stagru.csv・stagru_shops.csv（docs/stagru.md）
import { nameKeys, matchName, toHiragana } from './namesearch.js';

/** 大文字小文字・全角半角・空白・記号のゆれをそろえる */
const flat = s =>
  String(s || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s・'’.,、。！!&＆_\-–:：（）()]/g, '');

/** お店1つ分の検索キー：選手名と同じ（漢字・ひらがな・ローマ字。ローマ字は kana から）に、英字の店名と記事での書き方を足す */
export function shopKeys({ name, kana, alias }) {
  return {
    ...nameKeys({ name, kana: kana || '' }),
    flat: [name, ...String(alias || '').split('／')].map(flat).filter(Boolean),
  };
}

/** 打った文字が、そのお店に合うか */
export function matchShop(keys, query) {
  const q = String(query || '').trim();
  if (!q) return true;
  if (matchName(keys, q)) return true;
  const f = flat(q);
  return !!f && keys.flat.some(k => k.includes(f));
}

// ジャンル：記事のおすすめメニューの言葉から決める（1つのお店が2つ以上に入ることもある。メニューがわからないお店はどこにも入れない）
const GENRES = [
  ['ごはん・弁当', /おにぎり(?!バーガー)|おむすび|弁当|BENTO|丼|柿の葉すし|タコライス|ナシゴレン|うなぎ|鰻|[惣総]菜/],
  [
    '肉・焼き鳥',
    /宮崎牛(?!カレー)|牛串|炭火(?!カフェ)|炭焼|もも焼き|ももやき|焼き?鳥|やきとり|むしむし|山賊焼き|ジャーク|ローストビーフ|豚バラ|ソーセージ/,
  ],
  ['カレー', /カレー(?!パン)|インド料理|キーマ|ナンセット/],
  [
    '麺・餃子・粉もの',
    /ラーメン|辛麺|うどん|パスタ(?!スティック)|焼きそば|ミーゴレン|餃子|ギョーザ|た[こコ]焼き|たこやき/,
  ],
  [
    'パン・バーガー・タコス',
    /バーガー|ホットドッグ|せっぺドック|チリドッグ|サンド|タコス|ブリトー|ラップ|コッペパン|エピ|メロンパン|カレーパン|テリチキパン|チーズナン|カレー、ナン|おかずクレープ/,
  ],
  [
    '揚げもの',
    /唐揚げ|からあげ|南蛮(?!バ)|南パン|フライドチキン|ヤンニョム|ポテト|もじゃぽて|ハットグ|コロッケ|コロコロチキン|ロケットチキン|メンチカツ/,
  ],
  [
    'スイーツ',
    /(?<!レ)アイス(?! ブレンド|）)|氷|けずりいちご|ソフトクリーム|ジェラート|菓子|スイーツ|ケーキ|シュークリーム|(?<!おかず)クレープ|チュロス|ワッフル|クロッフル|飴|チョコ|ティラミス|ブラウニー|マフィン|ぷりん|10円パン|[あ揚]げ[ぱパ][んン]|たい焼き|回転焼き|団子|大福|カステラ|饅頭|ドーナツ|デザート|ヨーグルト|ボウル|アサイー|メロンパン|クラッカー|わらび餅|クロワッサン|焼き芋/,
  ],
  [
    'ドリンク',
    /飲料|飲み物|ドリンク|コーヒー|COFFEE|珈琲|ラテ|オ・?レ|ジュース|スカッシュ|スムージー|ソーダ|レモネード|タピオカ|アルコール|ビール|ハイボール|アイス ブレンド/,
  ],
];
export const STAGRU_GENRES = GENRES.map(([g]) => g);
/** メニューの文（いくつでも）→ ジャンル */
export const genresOf = items => GENRES.filter(([, re]) => items.some(i => re.test(i))).map(([g]) => g);

/** 出店回数の分け方（しぼりこみ用。多い順に並べることはしない＝ランキングにしない） */
export const STAGRU_FREQ = [
  ['10', '10回以上'],
  ['5', '5〜9回'],
  ['2', '2〜4回'],
  ['1', '1回'],
  ['0', '2025シーズンだけ'],
];
export const freqOf = n => STAGRU_FREQ.find(([min]) => n >= Number(min))[0];

const hira = s => flat(toHiragana(s));
// メニューによく出る漢字のよみ（「ぎょうざ」「からあげ」などでも見つかるように）
const YOMI = {
  餃子: 'ぎょうざ',
  唐揚: 'からあ',
  焼き鳥: 'やきとり',
  焼鳥: 'やきとり',
  炭火焼: 'すみびやき',
  珈琲: 'こーひー',
  鰻: 'うなぎ',
  弁当: 'べんとう',
  飴: 'あめ',
  かき氷: 'かきごおり',
  南蛮: 'なんばん',
  肉巻き: 'にくまき',
  焼き菓子: 'やきがし',
  団子: 'だんご',
  辛麺: 'からめん',
  豚汁: 'とんじる',
  牛串: 'ぎゅうくし',
};
const yomi = s => Object.entries(YOMI).reduce((t, [k, v]) => t.replaceAll(k, v), hira(s));
/** 打った文字が入っているメニュー（なければ undefined）。ひらがな・英字の1文字だけでは探さない（ほとんどのお店に合ってしまうので） */
export function matchItem(items, query) {
  const f = hira(query);
  return !f || /^[ぁ-んーa-z0-9]$/.test(f)
    ? undefined
    : items.find(i => hira(i).includes(f) || yomi(i).includes(yomi(query)));
}

const md = d => {
  const [, m, dd] = d.split('-');
  return `${Number(m)}/${Number(dd)}`;
};

// クラブ公式サイトのお知らせ「スタジアムグルメ」の一覧。年を付けないと何も出ないので、
// ホームゲームがあった（または7日以内にある）いちばん新しい年にする（オフの1月に、空の一覧へ案内しないように）
export function stagruNewsUrl(homeDates, today) {
  const limit = new Date(Date.parse(`${today}T00:00:00Z`) + 7 * 864e5).toISOString().slice(0, 10);
  const last =
    homeDates
      .filter(d => d && d <= limit)
      .sort()
      .at(-1) || today;
  return `https://www.tegevajaro.com/news/categories/25?year=${last.slice(0, 4)}`;
}

export function stagruData(rows, shopRows) {
  const dated = rows.filter(r => r.date);
  // 試合ごと（新しい順）
  const byGame = new Map();
  for (const r of dated) {
    if (!byGame.has(r.date))
      byGame.set(r.date, { date: r.date, opponent: r.opponent, competition: r.competition, rows: [] });
    byGame.get(r.date).rows.push(r);
  }
  const games = [...byGame.values()]
    .sort((a, b) => b.date.localeCompare(a.date))
    .map(g => ({
      ...g,
      label: `${md(g.date)} ${g.opponent}戦${/J2|百年構想リーグ$/.test(g.competition) ? '' : `（${g.competition.replace(/百年構想リーグ /, '')}）`}`,
      rows: g.rows.map(r => ({ shop: r.shop, item: r.item, first: r.first_note })),
    }));

  // お店ごと（よみの順。よみがわからないお店は最後に、名前の順で）
  const shops = shopRows
    .map(s => {
      const mine = dated.filter(r => r.shop_id === s.id).sort((a, b) => b.date.localeCompare(a.date));
      const items = [...new Set(mine.map(r => r.item).filter(Boolean))]; // 新しい順
      return {
        id: s.id,
        name: s.name,
        kana: s.kana,
        alias: s.names_in_news,
        count: mine.length,
        date: mine[0]?.date || '',
        last: mine[0] ? md(mine[0].date) : '',
        item: items[0] || '',
        items,
        genres: genresOf(items),
        freq: freqOf(mine.length),
      };
    })
    .sort((a, b) => !a.kana - !b.kana || (a.kana || a.name).localeCompare(b.kana || b.name, 'ja'));

  return { matches: games.length, games, shops };
}
