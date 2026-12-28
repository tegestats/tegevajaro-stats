// 運営への知らせ（Discord）と利用状況のまとめ。数だけを扱い、名前やカードの番号は出さない
// DISCORD_WEBHOOK（秘密の値）があるときだけ送る。tools/card_admin.mjs の card:stats も同じ SQL と文を使う
import { jstDay } from '../../worker/src/validate.js';

const today = () => jstDay(new Date(Date.now()));
export function notify(env, ctx, title, lines = []) {
  if (!env.DISCORD_WEBHOOK || !ctx) return;
  ctx.waitUntil(
    fetch(env.DISCORD_WEBHOOK, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: [`**${title}**`, ...lines.filter(Boolean)].join('\n').slice(0, 1900),
        allowed_mentions: { parse: [] },
      }),
    }).catch(() => {}),
  );
}
/** 同じ知らせを1回だけにする印。はじめてなら true */
const once = async (env, k, v) =>
  !!(
    await env.DB.prepare(
      'INSERT INTO card_flags (k, v) VALUES (?1, ?2) ON CONFLICT(k) DO UPDATE SET v = ?2 WHERE v != ?2',
    )
      .bind(k, v)
      .run()
  ).meta.changes;

/** 受付・読み・書きの数。毎回は書かず、20回に1回だけ20倍して足す（数えるための書きこみを増やさない） */
export const SAMPLE = 20;
export async function usageAlarm(env, ctx, use, dice = Math.random()) {
  if (dice * SAMPLE >= 1) return;
  const day = today(),
    add = { req: 1, rr: use.rr + 2, rw: use.rw + 0.2 },
    lim = { req: ['受付', env.LIMIT_REQ], rr: ['読み', env.LIMIT_READ], rw: ['書き', env.LIMIT_WRITE] };
  const res = await env.DB.batch(
    Object.entries(add).map(([k, n]) =>
      env.DB.prepare(
        'INSERT INTO card_daily (day, k, n) VALUES (?1, ?2, ?3) ON CONFLICT(day, k) DO UPDATE SET n = n + ?3 RETURNING n',
      ).bind(day, k, Math.round(n * SAMPLE)),
    ),
  );
  for (const [i, k] of Object.keys(add).entries()) {
    const n = res[i].results[0].n,
      max = Number(lim[k][1]) || 0,
      pct = max ? (n / max) * 100 : 0,
      lv = pct >= 80 ? 80 : pct >= 50 ? 50 : 0;
    // 80%を知らせたあとに50%を知らせないよう、段ごとに印を分ける
    if (lv && (await once(env, `use_${k}_${lv}`, day)))
      notify(env, ctx, `⚠️ テゲサポカード：1日の上限の${lv}%に届きました`, [
        `${lim[k][0]} 約${n.toLocaleString('ja-JP')}／${max.toLocaleString('ja-JP')}`,
        '上限はアカウント全体で数えます。切りかえ手順は docs/card.md',
      ]);
  }
}
/** 保存の失敗が急に増えた日に1回だけ：20件以上で、前の7日の平均の3倍以上 */
export async function failAlarm(env, ctx) {
  const day = today(),
    from = jstDay(new Date(Date.now() - 7 * 86400e3)),
    n = (await env.DB.prepare("SELECT n FROM card_daily WHERE day = ? AND k = 'fail'").bind(day).first())?.n || 0;
  if (n < 20) return;
  const avg =
    ((
      await env.DB.prepare("SELECT SUM(n) AS n FROM card_daily WHERE k = 'fail' AND day >= ? AND day < ?")
        .bind(from, day)
        .first()
    )?.n || 0) / 7;
  if (n >= avg * 3 && (await once(env, 'alarm', day)))
    notify(env, ctx, '⚠️ テゲサポカード：保存の失敗が増えています', [
      `今日 ${n}件（前の7日の平均 ${avg.toFixed(1)}件）`,
      '`npm run card:stats`',
    ]);
}
export async function countAlarm(env, ctx, n) {
  if ([300, 1000, 3000].includes(n) && (await once(env, `mile${n}`, '1')))
    notify(env, ctx, `📇 テゲサポカードが${n.toLocaleString('ja-JP')}枚になりました`, [
      '人数の目安と切りかえ手順は docs/card.md',
    ]);
}

export const STAT_NAMES = {
  created: '作った',
  deleted: '消した',
  meet: '会って交換',
  fail: '保存の失敗',
  limit: '上限で断った',
};
export const STAT_SQL = {
  now: "SELECT COUNT(*) AS cards, COALESCE(SUM(used_day > ?1), 0) AS d7, COALESCE(SUM(used_day > ?2), 0) AS d30, COALESCE(SUM(status != 'ok'), 0) AS stopped FROM cards",
  daily: 'SELECT day, k, n FROM card_daily WHERE day > ?1 ORDER BY day',
};
export const statDays = (now = Date.now()) => [7, 30].map(d => jstDay(new Date(now - d * 86400e3)));
export function statLines(now, rows, matchDays, since) {
  const by = new Map();
  for (const x of rows) if (x.day > since) by.set(x.day, { ...by.get(x.day), [x.k]: x.n });
  const row = o =>
      Object.entries(STAT_NAMES)
        .filter(([k]) => o[k])
        .map(([k, n]) => `${n}${o[k]}`)
        .join('・') || 'なし',
    md = new Set(matchDays),
    games = [...by].filter(([d]) => md.has(d));
  const top = k => Math.max(0, ...[...by.values()].map(o => o[k] || 0)).toLocaleString('ja-JP');
  return [
    `いまのカード ${now.cards}枚／7日以内に使った ${now.d7}・30日以内 ${now.d30}／止めている ${now.stopped}`,
    ...[...by].map(([d, o]) => `${d}${md.has(d) ? '（試合の日）' : ''} ${row(o)}`),
    `試合の日の交換：${games.length ? games.map(([d, o]) => `${d} ${o.meet || 0}`).join('・') : 'なし'}`,
    `いちばん多い日の見積もり：受付${top('req')}・読み${top('rr')}・書き${top('rw')}`,
  ];
}
export async function weekly(env, ctx, matchDays) {
  const [d7, d30] = statDays(),
    now = await env.DB.prepare(STAT_SQL.now).bind(d7, d30).first(),
    { results } = await env.DB.prepare(STAT_SQL.daily).bind(d7).all();
  notify(env, ctx, '📇 テゲサポカード：1週間のまとめ', [
    ...statLines(now, results, matchDays, d7),
    '控えを取る日です：`npm run card:backup`',
  ]);
}
