// 試合日モード（トップ）：前日・当日・試合中・勝った翌日までの「いつからいつまで、どの場面か」を、日程と結果から作る計算
// ビルドで時間割（windows）を作ってページに入れ、開いたときにブラウザが今の時刻（日本時間）で選ぶ（src/config/inline.js の MATCHDAY_EARLY）
// 日程は fixtures.csv、結果は matches.csv だけ。日程を直せば、次のビルドで自動でついてくる
import { jpDay } from './yosou.js';
const H = 3600e3,
  DAY = 24 * H;
const LIVE = 2 * H; // 試合中とみなす時間（ヘッダーの「次の試合」と同じ）

/** 日本時間の日付（と時刻）→ その瞬間 */
export const jst = (date, time = '00:00') => Date.parse(`${date}T${time.padStart(5, '0')}:00+09:00`);
const hasTime = t => /^\d{1,2}:\d{2}$/.test(t || '');
const DONE = ['勝', '分', '負'];

const info = (m, opp) => ({
  a: `第${m.round}節 ${opp}戦`,
  w: `${jpDay(m.date)}${hasTime(m.kickoff) ? ` ${m.kickoff}` : ''}・${m.ha === 'H' ? 'ホーム' : 'アウェイ'}`,
});

/**
 * 場面の時間割。前にあるものほど優先（前の試合に勝った翌日が次の試合の前日なら、「いよいよ明日！」を出す）
 * m＝場面（before・day・live・win）、f・t＝いつから・いつまで、k＝キックオフ、a＝節と相手、w＝日時・ホーム／アウェイ、s＝スコア
 * ahead＝先の何試合ぶんを作るか（ページは毎日作り直すので、近い試合だけでよい）
 * 引き分け・負け・結果がまだの試合は、終わったあとの場面を作らない（＝ふだんのトップ）
 */
export function matchdayWindows({ fixtures, matches, clubFull, ahead = Infinity }) {
  const done = matches.filter(m => DONE.includes(m.result)).sort((a, b) => b.date.localeCompare(a.date));
  const played = new Set(done.map(m => String(m.round)));
  const next = fixtures
    .filter(f => f.date && !played.has(String(f.round)))
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, ahead);
  const out = [];
  for (const f of next) {
    const d = jst(f.date),
      k = hasTime(f.kickoff) ? jst(f.date, f.kickoff) : 0,
      i = info(f, f.opponent_full || clubFull(f.opponent));
    out.push({ m: 'before', f: d - DAY, t: d, k, ...i }, { m: 'day', f: d, t: k || d + DAY, k, ...i });
    if (k) out.push({ m: 'live', f: k, t: k + LIVE, ...i });
  }
  if (done[0]?.result === '勝') out.push(winOf(done[0], clubFull));
  return out;
}
const winOf = (m, clubFull) => ({
  m: 'win',
  f: jst(m.date),
  t: jst(m.date) + 2 * DAY,
  ...info(m, clubFull(m.opponent)),
  s: `${m.gf}-${m.ga}`,
});

/** 今の場面（なければ null＝ふだんのトップ）。ページの MATCHDAY_EARLY と同じ選び方 */
export const pickWindow = (windows, now) => windows.find(w => w.f <= now && now < w.t) || null;

/** テスト用サイトの ?mode= 用の見本（本番のページには入れない）。k はキックオフまでの残り時間（ミリ秒） */
export function demoWindows({ fixtures, matches, clubFull }) {
  const all = matchdayWindows({ fixtures, matches, clubFull }),
    one = m => all.find(w => w.m === m);
  const win = matches.filter(m => m.result === '勝').sort((a, b) => b.date.localeCompare(a.date))[0];
  const demo = {
    before: one('before') && { ...one('before'), k: 26 * H },
    day: one('day') && { ...one('day'), k: 3 * H },
    live: one('live'),
    win: win && winOf(win, clubFull),
  };
  return Object.fromEntries(Object.entries(demo).filter(([, v]) => v));
}
