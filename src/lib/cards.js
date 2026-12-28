// X のリンクカード（URL を貼ると出るサムネイル）で中身を伝えるポスト。注目トピック・ランキング・スコア予想の1件ずつ
// - 画像：/share/〇〇.jpg（1200×630。src/lib/shareimg.js の cardTree）
// - 受け口のページ：/s/〇〇/（カードの画像と文だけを持ち、開いた人はすぐ元の場所へ移る。検索には出さない）
// ポストの文は短く（見出し1行＋ハッシュタグ）、URL はこの受け口。画像は添付しない（添付するとリンクカードが出ない）
import { SITE } from '../config/site.js';
import { getShareables, sharePath, readCsv } from './data.js';
import { yosouData, verdict, YOSOU_UI_MAX } from './yosou.js';
import { clubFull } from '../config/clubs.js';
import { todayJst } from './bday.js';

/** 受け口と画像の名前（t-〇〇-節・r-〇〇-節・y-節-得点-失点）。
 * 注目トピック・ランキングは中身が節ごとに変わるので、名前に節を入れる（X は同じ URL の画像をしばらく覚えているので、
 * 名前が同じだと前の節のサムネイルが出てしまう）。前の節にポストしたカードの名前（節なし）は legacySlug で受け口だけ残す */
const ROUND = Number(String(SITE.roundLabel).replace(/\D/g, '')) || 0;
export const cardSlug = item => (item.kind === 'y' ? `${item.kind}-${item.id}` : `${item.kind}-${item.id}-${ROUND}`);
export const legacySlug = item => (item.kind === 'y' ? null : `${item.kind}-${item.id}`);
export const cardPage = item => `s/${cardSlug(item)}/`;
export const cardImg = item => `share/${cardSlug(item)}.jpg`;

/** スコア予想：次の試合について、選べるスコア（負け予想なし）の分だけ。節を名前に入れ、次の節の予想と混ざらないようにする */
export function yosouCards() {
  const { open } = yosouData({
    fixtures: readCsv('fixtures'),
    matches: readCsv('matches'),
    clubFull,
    today: todayJst().toISOString().slice(0, 10),
  });
  if (!open) return [];
  const out = [];
  for (let gf = 0; gf <= YOSOU_UI_MAX; gf++)
    for (let ga = 0; ga <= gf; ga++) {
      out.push({
        kind: 'y',
        id: `${open.round}-${gf}-${ga}`,
        tag: 'YOSOU',
        icon: 'target',
        label: 'わたしのスコア予想',
        timeless: true,
        headline: `第${open.round}節 ${open.oppFull}戦`,
        big: `${gf}-${ga}`,
        sub: verdict(gf, ga),
        credit: [
          `${open.day} ${open.kickoffLabel}・${open.ha === 'H' ? 'ホーム' : 'アウェイ'}`,
          '予想は tegestats.com/yosou/',
        ],
        cheer: 'みんなもスコアを予想しよう！',
        title: `第${open.round}節 ${open.oppFull}戦のスコア予想は「${gf}-${ga}」`,
        text: `第${open.round}節 ${open.oppFull}戦のスコア予想は「${gf}-${ga}」！ ${verdict(gf, ga)}`,
        target: 'yosou/',
      });
    }
  return out;
}

/** リンクカードを作るものすべて（注目トピック・ランキング・スコア予想） */
export function cardItems() {
  return [
    ...getShareables()
      .filter(s => s.kind === 't' || s.kind === 'r')
      .map(s => ({ ...s, title: s.headline.split('\n')[0], target: sharePath(s) })),
    ...yosouCards(),
  ];
}

/** ポストの URL（受け口のページ） */
export const cardUrl = item => `${SITE.url}/${cardPage(item)}`;
