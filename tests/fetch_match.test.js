// tools/fetch_match.mjs（ブラウザなしで試合の記録を取る道具）の読み取り。ページは架空の小さな見本
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMatch, parseStandings } from '../tools/fetch_match.mjs';

const el = (props, key = null) => ['$', 'div', key, props];
const player = (id, name, team) =>
  el({
    href: `/player/${id}`,
    children: [
      el({ legacyPlayerPhotoLookup: { teamNameKey: team } }),
      el({ className: 'm-lineup-list-item__name', children: name }),
    ],
  });
const page = ({ starters = 11 } = {}) => {
  const rows = {
    1: el({
      formations: [
        {
          homeTeam: { teamName: '架空クラブ', players: [] },
          awayTeam: {
            teamName: 'テゲバジャーロ宮崎',
            formation: '4-4-2',
            players: Array.from({ length: starters }, (_, i) => ({ id: 100 + i, positionX: i, positionY: 0 })),
          },
        },
      ],
    }),
    2: el({
      events: [
        {
          period: '後半',
          time: 45,
          extraTime: 2,
          homePlayers: [{ name: '相手 交代', eventType: 'sub-in' }],
          awayPlayers: [
            { name: '宮崎 入', eventType: 'sub-in' },
            { name: '宮崎 出', eventType: 'sub-out' },
          ],
        },
        { period: '後半', time: 10, awayPlayers: [{ name: '宮崎 得点', eventType: 'goal' }] },
        // 宮崎の得点になった、相手のオウンゴール（宮崎の側に載る）
        { period: '前半', time: 5, awayPlayers: [{ name: '相手 オウン', eventType: 'own-goal' }] },
      ],
    }),
    3: el({ children: '$L4' }, "widget-container-55'-1"),
    4: el({ assistPlayer: { name: '宮崎 助' } }),
    5: el({
      className: 'x__reserve-members',
      children: ['$L6', player(8, '宮崎 控一', 'miyazaki'), player(9, '宮崎 控二', 'miyazaki')],
    }),
    6: player(7, '相手 控', 'other'),
  };
  const flight = Object.entries(rows)
    .map(([k, v]) => `${k}:${JSON.stringify(v)}\n`)
    .join('');
  return `<title>架空 vs 宮崎（2027年2月3日）</title>
<p>入場者数<!-- -->:<!-- --> 1,234人</p><p>天候 : 晴れ ｜ 気温 : 9.5℃</p>
<h2>チームスタッツ</h2><p>13</p><p>4</p><p>41%</p><template id="P:1"></template><p>17 2 59% 73% 6 14 2 13 3 0</p>
<div hidden id="S:1"><p>60%</p><p>3 13 0 12 1 1</p></div><script>$RS("S:1","P:1")</script>
<script>self.__next_f.push(${JSON.stringify([1, flight])})</script>`;
};
const URL_ = 'https://www.jleague.jp/match/j2/2027/020301/stats/';

test('試合ページ：先発・控え・出来事・アシスト・スタッツを読む', () => {
  const j = parseMatch(page(), URL_);
  assert.equal(j.url, '/match/j2/2027/020301/');
  assert.equal(j.date, '2027-02-03');
  assert.equal(j.ha, 'A');
  assert.equal(j.bench, '宮崎 控一・宮崎 控二');
  assert.deepEqual(j.ev, [
    '5|前半5分|O|og|相手 オウン',
    '55|後半10分|M|g|宮崎 得点',
    '92|後半45分+2|M|out|宮崎 出',
    '92|後半45分+2|M|in|宮崎 入',
  ]);
  assert.deepEqual(j.assists, { 55: '宮崎 助' });
  assert.deepEqual([j.att, j.weather, j.temp], ['1234', '晴れ', '9.5']);
  assert.deepEqual(j.mz, { shots: '17', on: '2', poss: '59', yc: '3', rc: '0' });
  assert.deepEqual(j.op, { shots: '13', on: '4', poss: '41', yc: '1', rc: '1' });
});

test('試合ページ：記録がそろっていなければ止まる', () => {
  assert.throws(() => parseMatch(page({ starters: 10 }), URL_), /先発11人/);
  assert.throws(() => parseMatch('<title>試合前</title>', URL_), /フォーメーション/);
});

test('順位表：暫定のとき、下がりうるいちばん下の順位を数える', () => {
  const club = (rank, name, pts, played) =>
    `<tr>${[rank, name, name, pts, played, 1, 1, 1, 1, 1, 0].map(x => `<td>${x}</td>`).join('')}</tr>`;
  const others = Array.from({ length: 15 }, (_, i) => club(i + 6, `下${i}`, 10, 22)).join('');
  const s = parseStandings(
    `<table>${club(1, '首位', 50, 21)}${club(2, 'テゲバジャーロ宮崎', 37, 22)}${club(3, '並ぶ', 34, 21)}${club(4, '届かない', 33, 21)}${club(5, '消化ずみ', 36, 22)}${others}</table>`,
  );
  assert.deepEqual([s.rank, s.pts, s.played, s.lowest], [2, 37, 22, 3]);
  assert.deepEqual(s.behind, ['首位', '並ぶ', '届かない']);
});
