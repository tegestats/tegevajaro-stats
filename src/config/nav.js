// サイトのメニュー（ページの一覧）。上のメニュー・「メニュー」の一覧は、すべてここから作る。
// ページを足すときは、ここに1行足すだけでよい（名前・アイコン・ひとこと・ページの中へ飛ぶチップ）。
//   path: ページの場所 / id: Base の current と同じ値 / label: メニューの名前
//   join: 読者が参加する・教えてくれたものでできている「みんなでつくる」ページ
//   icon: 下の NAV_IC の名前 / desc: 「メニュー」のタイルに出すひとこと（何ができるかがすぐわかるように。ひねらない）
//   chips: ページの中のまとまりへ直接飛ぶチップ [アンカー, 名前]（アコーディオンの id。たたまれていたら開く）
//   wide: 「メニュー」のタイルを横いっぱいにする（チップがあるページは自動で横いっぱい）
//   since: 公開した日（サイトを組み立てた日から見て NEW_DAYS 日のあいだ、タイルに NEW を付ける）
//   off: true のあいだは、どのサイトにも出さない
//   test: true にすると、テスト用サイトだけに出す（本番に出す前のページ）
// 英語表示：label・desc・チップの名前を変えたら src/i18n/dict-pages.json にも足す（npm run i18n:check）
import { SITE } from './site.js';

export const NEW_DAYS = 30;

const ALL = [
  { path: '', id: 'topics', label: 'トピック', icon: 'house', desc: '直近5試合と今季の話題' },
  {
    path: 'ranking/',
    id: 'ranking',
    label: 'ランキング',
    icon: 'trophy',
    desc: '選手の称号になるランキング',
    chips: [
      ['goal', 'ゴール'],
      ['time', '出場'],
      ['team', '貢献'],
      ['play', 'プレー'],
      ['trivia', 'トリビア'],
      ['history', '歴代'],
    ],
  },
  {
    path: 'quiz/',
    id: 'quiz',
    label: 'クイズ',
    icon: 'quiz',
    desc: '1日3問、テゲバのクイズ',
    off: !SITE.quiz,
    since: SITE.quizOpen,
  },
  {
    path: 'players/',
    id: 'players',
    label: '選手',
    icon: 'user',
    desc: '選手名鑑と、年齢・出身・母校',
    chips: [
      ['titles', '名鑑'],
      ['links', '母校'],
      ['roots', 'チーム'],
    ],
  },
  { path: 'goals/', id: 'goals', label: 'ハイライト', icon: 'play', desc: '試合ごとのスタメンとゴール' },
  { path: 'schedule/', id: 'schedule', label: '日程', icon: 'calendar', desc: '次の試合とこれからの日程' },
  { path: 'history/', id: 'history', label: '歴史', icon: 'flag', desc: '2021年からの全試合の記録' },
  { path: 'chants/', id: 'chants', label: 'チャント', icon: 'music', desc: '選手・チームのチャントを予習' },
  { path: 'stagru/', id: 'stagru', label: 'スタグル', icon: 'food', desc: 'ホームゲームに出店したお店' },
  { path: 'yosou/', id: 'yosou', label: '予想', icon: 'target', desc: '次の試合のスタメンとスコア', join: true },
  { path: 'card/', id: 'card', label: 'カード', icon: 'card', desc: '自分のカードをQRで交換', join: true, test: true },
  {
    path: 'tegesuki/',
    id: 'tegesuki',
    label: 'てげ好き',
    icon: 'hearts',
    desc: 'テゲバの好きなところを語る',
    join: true,
  },
  { path: 'spots/', id: 'spots', label: 'みやざき', icon: 'pin', desc: 'おすすめとアウェイ観戦', join: true },
  { path: 'links/', id: 'links', label: 'リンク', icon: 'link', desc: 'テゲバを発信する人のリンク集', join: true },
  {
    path: 'oshiete/',
    id: 'oshiete',
    label: '教えて！',
    icon: 'hand',
    desc: 'テゲスタ！に教える入口',
    join: true,
    wide: true,
  },
];

export const NAV = ALL.filter(n => !n.off && (!n.test || SITE.test));
/** 「メニュー」のタイルを横いっぱいにするか */
export const isWide = n => !!(n.chips || n.wide);

// 「知ってると便利」：ページの奥にあって気づかれにくい機能へ近道する（「メニュー」の一覧のいちばん下）
//   href: 飛び先（ページ＋アンカー）。lang: 英語・日本語の切りかえ（ヘッダーの EN ボタンと同じ動き）
export const TIPS = [
  { href: 'schedule/#cal', icon: 'calendar', label: '日程をカレンダーに' },
  { href: '#milestones', icon: 'flag', label: '記録まであと少し' },
  { href: 'updates/', icon: 'sparkle', label: '新しくなったこと' },
  { lang: true, icon: 'globe', label: 'English' },
];

/** サイトを組み立てた日（日本時間）から見て、公開して NEW_DAYS 日以内なら true */
export const isNew = (n, now = Date.now()) => {
  if (!n.since) return false;
  const days = (now + 9 * 36e5 - Date.parse(n.since)) / 864e5;
  return days >= 0 && days < NEW_DAYS;
};

// メニューのアイコン（線の絵。24×24、stroke で描く）。meta.js のアイコンと同じ描き方
export const NAV_IC = {
  house: '<path d="M3.8 11.2L12 4l8.2 7.2"/><path d="M6 9.6V20h12V9.6"/><path d="M10 20v-5h4v5"/>',
  trophy:
    '<path d="M8 4h8v5.2a4 4 0 01-8 0z"/><path d="M8 6H5c0 3 1.5 4.2 3 4.2M16 6h3c0 3-1.5 4.2-3 4.2"/><path d="M12 13.2V17M9 20.5h6M10 17h4"/>',
  user: '<circle cx="12" cy="8" r="3.6"/><path d="M4.5 20.5c.8-4 3.8-6.2 7.5-6.2s6.7 2.2 7.5 6.2"/>',
  play: '<circle cx="12" cy="12" r="8.6"/><path d="M10.2 8.6l5 3.4-5 3.4z"/>',
  calendar: '<rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M4 9.8h16M8.2 3v4M15.8 3v4"/>',
  flag: '<path d="M6 21V3.8"/><path d="M6 4.3c4-2 8 2 12 0v8.2c-4 2-8-2-12 0"/>',
  music:
    '<path d="M9 18V5.5l11-2.3V16"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/><path d="M9 9.3l11-2.3"/>',
  food: '<path d="M7 3v7.5a2 2 0 002 2V21M5 3v5.5a2 2 0 002 2M9 3v5.5a2 2 0 01-2 2"/><path d="M17 21V3c-2.2 1.2-3.3 3.6-3.3 6.5V13H17"/>',
  target: '<circle cx="12" cy="12" r="8.6"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.4"/>',
  card: '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><circle cx="9" cy="10.6" r="1.9"/><path d="M6 16c.4-1.7 1.5-2.6 3-2.6s2.6.9 3 2.6M14.5 10h3.2M14.5 13.6h3.2"/>',
  quiz: '<circle cx="12" cy="12" r="8.6"/><path d="M9.4 9.6a2.7 2.7 0 115 1.4c-.7 1-2.3 1.4-2.3 3"/><path d="M12.1 17v.1"/>',
  hearts:
    '<path d="M9.3 18.3S3 14.7 3 10.1a3.2 3.2 0 016.1-1.4"/><path d="M15 20.3s-5.6-3.3-5.6-7.3a2.9 2.9 0 015.6-1.4 2.9 2.9 0 015.6 1.4c0 4-5.6 7.3-5.6 7.3z"/>',
  pin: '<path d="M12 21s-6.2-6-6.2-11.2a6.2 6.2 0 0112.4 0C18.2 15 12 21 12 21z"/><circle cx="12" cy="9.8" r="2.2"/>',
  link: '<rect x="2.5" y="8.5" width="11" height="7" rx="3.5"/><rect x="10.5" y="8.5" width="11" height="7" rx="3.5"/>',
  hand: '<path d="M7 12.5V6.5a1.5 1.5 0 013 0V11M10 10.5V5a1.5 1.5 0 013 0v5.5M13 10.5V6a1.5 1.5 0 013 0v6M16 11.5a1.5 1.5 0 013 0v2.8c0 4-3 7-7 7-3 0-5-2-6.5-4.6L3.8 13.5a1.4 1.4 0 012.3-1.6L7 13.3"/>',
  sparkle:
    '<path d="M11 3c.8 4 2.5 6 6.5 7-4 1-5.7 3-6.5 7-.8-4-2.5-6-6.5-7 4-1 5.7-3 6.5-7z"/><path d="M19 14.5c.3 1.5 1 2.2 2.5 2.5-1.5.3-2.2 1-2.5 2.5-.3-1.5-1-2.2-2.5-2.5 1.5-.3 2.2-1 2.5-2.5z"/>',
  globe:
    '<circle cx="12" cy="12" r="8.6"/><path d="M3.4 12h17.2M12 3.4c2.4 2.4 3.6 5.3 3.6 8.6s-1.2 6.2-3.6 8.6c-2.4-2.4-3.6-5.3-3.6-8.6s1.2-6.2 3.6-8.6z"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
};
export const navSvg = k =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${NAV_IC[k] || ''}</svg>`;
