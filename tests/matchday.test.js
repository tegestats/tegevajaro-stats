// 試合日モード：前日・当日・試合中・勝利・引き分け・負け・結果がまだ、の判定（日本時間）と、?mode= が本番で効かないこと
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readCsv } from '../src/lib/data.js';
import { matchdayWindows, demoWindows, pickWindow } from '../src/lib/matchday.js';
import { MATCHDAY_EARLY } from '../src/config/inline.js';

const clubFull = s => s;
const F = (round, date, kickoff = '14:00') => ({
  round: String(round),
  date,
  kickoff,
  opponent: '山形',
  opponent_full: 'モンテディオ山形',
  ha: 'H',
});
const M = (round, date, gf, ga, result) => ({
  round: String(round),
  date,
  kickoff: '14:00',
  opponent: '大分',
  ha: 'A',
  gf: String(gf),
  ga: String(ga),
  result,
});
const mode = (fixtures, matches, at) =>
  pickWindow(matchdayWindows({ fixtures, matches, clubFull }), Date.parse(`${at}+09:00`))?.m ?? null;
const fx = [F(1, '2027-02-21'), F(2, '2027-02-28')];

test('前日・当日・試合中・試合のあと（結果がまだ）', () => {
  const at = t => mode(fx, [], t);
  assert.equal(at('2027-02-19T23:59:59'), null);
  assert.equal(at('2027-02-20T00:00:00'), 'before');
  assert.equal(at('2027-02-20T23:59:59'), 'before');
  assert.equal(at('2027-02-21T00:00:00'), 'day');
  assert.equal(at('2027-02-21T13:59:59'), 'day');
  assert.equal(at('2027-02-21T14:00:00'), 'live');
  assert.equal(at('2027-02-21T15:59:59'), 'live');
  assert.equal(at('2027-02-21T16:00:00'), null); // 結果がまだ：勝ったと出さない
  assert.equal(at('2027-02-22T10:00:00'), null);
});

test('勝利は翌日まで。引き分け・負けは何も出さない', () => {
  const at = (r, t) => mode(fx, [M(1, '2027-02-21', ...r)], t);
  for (const t of ['2027-02-21T16:05:00', '2027-02-22T23:59:59']) {
    assert.equal(at([1, 0, '勝'], t), 'win');
    assert.equal(at([1, 1, '分'], t), null);
    assert.equal(at([0, 1, '負'], t), null);
    assert.equal(at(['', '', ''], t), null); // 行だけあって結果が空
  }
  assert.equal(at([1, 0, '勝'], '2027-02-23T00:00:00'), null);
  // 試合中の時間でも、結果が入ったら「いま、声を届けよう！」は出さない
  assert.equal(at([1, 1, '分'], '2027-02-21T15:59:00'), null);
});

test('前の勝ちは、そのあとの試合に負けたら出さない。勝った翌日が次の試合の前日なら「いよいよ明日！」', () => {
  assert.equal(mode([], [M(1, '2027-02-20', 1, 0, '勝'), M(2, '2027-02-21', 0, 1, '負')], '2027-02-21T20:00:00'), null);
  assert.equal(mode([F(2, '2027-02-23')], [M(1, '2027-02-21', 1, 0, '勝')], '2027-02-22T10:00:00'), 'before');
});

test('日程が変わったら（延期・節の順番の入れ替わり・時刻未定）ついてくる', () => {
  assert.equal(mode([F(1, '2027-05-05'), F(2, '2027-02-28')], [], '2027-02-21T10:00:00'), null);
  assert.equal(mode([F(1, '2027-05-05'), F(2, '2027-02-28')], [], '2027-02-27T10:00:00'), 'before');
  const w = matchdayWindows({ fixtures: [F(1, '2027-02-21', '')], matches: [], clubFull });
  assert.deepEqual(
    w.map(x => [x.m, x.k]),
    [
      ['before', 0],
      ['day', 0],
    ],
  ); // 時刻未定：秒読みも「試合中」も出さない
  assert.equal(w[0].w, '2/21（日）・ホーム');
});

test('今のデータ：どの試合も前日・当日・試合中があり、日付が正しい', () => {
  const fixtures = readCsv('fixtures'),
    matches = readCsv('matches'),
    played = new Set(matches.map(m => m.round));
  for (const f of fixtures.filter(f => !played.has(f.round))) {
    assert.equal(mode(fixtures, matches, `${f.date}T00:00:00`), 'day', `第${f.round}節`);
    if (f.kickoff) assert.equal(mode(fixtures, matches, `${f.date}T${f.kickoff}:00`), 'live', `第${f.round}節`);
  }
});

// ページに直接書くスクリプト（MATCHDAY_EARLY）をそのまま動かす
function page(data, now, search = '') {
  const parts = {},
    el = {
      dataset: {},
      hidden: true,
      querySelector: s => (s === 'script' ? { textContent: JSON.stringify(data) } : (parts[s] ||= {})),
    };
  class D extends Date {
    static now() {
      return now;
    }
  }
  new Function('document', 'location', 'Date', MATCHDAY_EARLY)({ currentScript: { parentElement: el } }, { search }, D);
  return { mode: el.hidden ? null : el.dataset.mode, parts, el };
}

test('ページのスクリプトも同じ場面を選ぶ', () => {
  const src = { fixtures: fx, matches: [M(0, '2027-02-14', 2, 1, '勝')], clubFull },
    list = matchdayWindows(src);
  for (let t = Date.parse('2027-02-13T00:00+09:00'); t < Date.parse('2027-03-02T00:00+09:00'); t += 1800e3)
    assert.equal(page({ list }, t).mode, pickWindow(list, t)?.m ?? null);
  const p = page({ list }, Date.parse('2027-02-15T09:00+09:00'));
  assert.deepEqual(
    [p.parts['[data-a]'].textContent, p.parts['[data-s]'].textContent, p.parts['[data-c]'].hidden],
    ['第0節 大分戦', '2-1', true],
  );
});

test('?mode= は見本（demo）があるテスト用サイトだけで効く', () => {
  const src = { fixtures: fx, matches: [M(0, '2027-02-10', 2, 1, '勝'), M(9, '2027-02-13', 0, 1, '負')], clubFull },
    list = matchdayWindows(src),
    quiet = Date.parse('2027-02-17T12:00+09:00');
  for (const m of ['before', 'day', 'live', 'win']) {
    assert.equal(page({ list, demo: demoWindows(src) }, quiet, `?mode=${m}`).mode, m);
    assert.equal(page({ list }, quiet, `?mode=${m}`).mode, null); // 本番
  }
  assert.equal(page({ list, demo: demoWindows(src) }, quiet, '?mode=lose').mode, null);
});
