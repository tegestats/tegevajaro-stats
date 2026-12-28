// ゴール・リプレイ：試合の選び方・スコアの正確さ・時間の割りふり
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readCsv } from '../src/lib/data.js';
import { replayMatch, goalAt, goalCall, winCall, schedule, REPLAY_MS } from '../src/lib/replay.js';

test('今のデータ：直近で勝った試合で、最後のスコアが matches.csv と同じ', () => {
  const matches = readCsv('matches'),
    r = replayMatch({ matches, goals: readCsv('goals_all') });
  const win = matches.filter(m => m.result === '勝').sort((a, b) => b.date.localeCompare(a.date))[0];
  assert.equal(r.match.round, win.round);
  assert.deepEqual([r.goals.at(-1).gf, r.goals.at(-1).ga], [Number(win.gf), Number(win.ga)]);
});

test('勝った試合は、どれも goals_all.csv の得点の数がスコアと合う', () => {
  const goals = readCsv('goals_all');
  for (const m of readCsv('matches').filter(m => m.result === '勝'))
    assert.ok(replayMatch({ matches: [m], goals }), `第${m.round}節の得点の記録がスコアと合わない`);
});

const M = (round, date, gf, ga, result) => ({ round: String(round), date, gf: String(gf), ga: String(ga), result });
const G = (round, time, team, scorer) => ({ round: String(round), time, team, scorer });

test('オウンゴール・追加時間・入力の途中の試合', () => {
  const goals = [
    G(1, '後半45+4分', '宮崎', '村越 凱光'),
    G(1, '前半45+2分', '相手', '甲府'),
    G(1, '後半1分', '宮崎', 'オウンゴール'),
  ];
  const matches = [M(1, '2026-08-08', 2, 1, '勝'), M(2, '2026-08-15', 1, 0, '勝'), M(3, '2026-08-22', 0, 1, '負')];
  const r = replayMatch({ matches, goals }); // 第2節は得点の記録がまだないので使わない
  assert.equal(r.match.round, '1');
  assert.deepEqual(
    r.goals.map(g => [g.min, g.us, g.gf, g.ga]),
    [
      [45, false, 0, 1],
      [46, true, 1, 1],
      [90, true, 2, 1],
    ],
  );
  assert.equal(goalCall(r.goals[1]), 'オウンゴールで得点！');
  assert.equal(goalCall(r.goals[2]), '村越 凱光 ゴール！');
  assert.equal(r.goals[0].scorer, ''); // 相手の得点者は出さない
  assert.equal(winCall(3, 1), '3-1 で勝利！');
  assert.equal(replayMatch({ matches: [M(3, '2026-08-22', 0, 1, '負')], goals }), null);
  assert.ok(goalAt('前半45+3分').order < goalAt('後半1分').order);
  assert.equal(goalAt('後半48分').min, 90); // 追加時間を足した書き方
  assert.ok(goalAt('後半45+2分').order < goalAt('後半48分').order);
});

test('時間の割りふり：全体は約7秒、同じ時間のゴールも1つずつ出る', () => {
  const s = schedule([
    { min: 10, us: true },
    { min: 10, us: false },
    { min: 90, us: true },
    { min: 90, us: true },
  ]);
  assert.equal(s.total, REPLAY_MS);
  assert.ok(
    s.at.every((t, i) => t < s.total && (i === 0 || t - s.at[i - 1] >= 200)),
    s.at.join(),
  );
  assert.equal(s.clock(0), 0);
  assert.ok(Math.abs(s.clock(s.total) - 90) < 1e-6);
  assert.ok(Math.abs(s.clock(s.at[2]) - 90) < 1e-6);
});
