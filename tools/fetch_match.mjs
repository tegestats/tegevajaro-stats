// 試合の記録を、ブラウザを使わずに Jリーグ公式の試合ページから取り、private/matches/<節>.json に保存する（Mac でもクラウドでも同じ）
// 使い方：node tools/fetch_match.mjs <節> [試合ページの URL]
// URL を省くと、日程（fixtures.csv）の日付とクラブの日程ページから探す。順位表も見て、次に打つコマンドを出す
// 取り出す中身と形は tools/jleague_extract.js（ブラウザ用）と同じ。公式のページの作りが変わって止まったら、そちらを使う
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const SITE = 'https://www.jleague.jp';
const MZ = '宮崎';

// ---- ページの読み取り ----
// ページの中のデータ（Next.js が埋めこむ「番号:JSON」の行）を、番号 → 中身 の表にする
export const readRows = html => {
  let s = '';
  for (const m of html.matchAll(/self\.__next_f\.push\((\[[\s\S]*?\])\)<\/script>/g)) {
    const a = JSON.parse(m[1]);
    if (a[0] === 1) s += a[1];
  }
  const rows = {};
  for (const m of s.matchAll(/(?:^|\n)([0-9a-f]+):([[{].*)/g)) {
    try {
      rows[m[1]] = JSON.parse(m[2]);
    } catch {
      // JSON ではない行は使わない
    }
  }
  return rows;
};
// 「$L12」「$12」のような、ほかの行への参照をたどる
const deref = (rows, n) => {
  for (let i = 0; i < 50 && typeof n === 'string'; i++) {
    const m = n.match(/^\$L?([0-9a-f]+)$/);
    if (!m || rows[m[1]] === undefined) break;
    n = rows[m[1]];
  }
  return n;
};
// 条件に合うものを、ページの並びの順に全部集める
const findAll = (rows, node, hit, out = [], depth = 0) => {
  const n = deref(rows, node);
  if (!n || typeof n !== 'object' || depth > 300) return out;
  if (hit(n)) out.push(n);
  else for (const x of Array.isArray(n) ? n : Object.values(n)) findAll(rows, x, hit, out, depth + 1);
  return out;
};
const firstOf = (rows, hit) => {
  for (const r of Object.values(rows)) {
    const f = findAll(rows, r, hit);
    if (f.length) return f[0];
  }
  return null;
};
const isEl = n => Array.isArray(n) && n[0] === '$' && n[3] && typeof n[3] === 'object';
const cls = n => (isEl(n) && typeof n[3].className === 'string' ? n[3].className : '');

// 見える文字。あとから届く部品（<div hidden id="S:1">）は、置き場所（<template id="P:1">）に戻してから読む
export const visibleText = html => {
  const parts = {};
  let h = html.replace(/<div hidden id="S:([^"]+)">([\s\S]*?)<\/div>(?=<script>[^<]*\$R[SC]\()/g, (_, id, body) => {
    parts[id] = body;
    return '';
  });
  for (let i = 0; i < 20 && /<template id="[PB]:/.test(h); i++)
    h = h.replace(/<template id="[PB]:([^"]+)"><\/template>/g, (_, id) => parts[id] ?? '');
  return h
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ');
};

// ---- 試合の記録 ----
export const parseMatch = (html, url) => {
  const rows = readRows(html),
    t = visibleText(html);
  const f = firstOf(rows, n => Array.isArray(n.formations) && n.formations.length)?.formations[0];
  if (!f) throw new Error('フォーメーションがない（試合前か、ページの作りが変わった）');
  const homeIsMz = f.homeTeam.teamName.includes(MZ);
  if (!homeIsMz && !f.awayTeam.teamName.includes(MZ)) throw new Error('宮崎の試合ではない');
  const mz = homeIsMz ? f.homeTeam : f.awayTeam,
    op = homeIsMz ? f.awayTeam : f.homeTeam;

  // 出来事。オウンゴールは得をしたチームの側に載るので、蹴った選手のチームの側に入れかえる
  const T = {
    goal: 'g',
    'own-goal': 'og',
    'sub-in': 'in',
    'sub-out': 'out',
    'yellow-card': 'y',
    'red-card': 'r',
    'second-yellow-card': 'y2',
  };
  const events = firstOf(rows, n => Array.isArray(n.events) && n.events.some(e => e?.period))?.events || [];
  const ev = events
    .flatMap(e =>
      [...(e.homePlayers || []).map(p => ['H', p]), ...(e.awayPlayers || []).map(p => ['A', p])].map(([s, p]) => [
        ((s === 'H') === homeIsMz) !== (p.eventType === 'own-goal') ? 'M' : 'O',
        p,
        `${e.period}${e.time}分${e.extraTime ? '+' + e.extraTime : ''}`,
        (e.period === '後半' ? 45 : 0) + Number(e.time) + Number(e.extraTime || 0),
      ]),
    )
    .filter(([side, p]) => side === 'M' || /goal/.test(p.eventType))
    .map(([side, p, label, min]) => `${min}|${label}|${side}|${T[p.eventType] || p.eventType}|${p.name}`)
    .reverse();

  // アシスト：得点の解説（分ごとの部品）にある assistPlayer
  const assists = {};
  const isWidget = n => isEl(n) && /^widget-container-\d+'/.test(n[2] || '');
  for (const r of Object.values(rows))
    for (const w of findAll(rows, r, isWidget)) {
      const name = findAll(rows, w[3], n => n.assistPlayer?.name)[0]?.assistPlayer.name;
      const m = w[2].match(/^widget-container-(\d+)'(?:\+?(\d+))?/);
      if (name) assists[Number(m[1]) + Number(m[2] || 0)] = name;
    }

  // 控え：両チームが交互に並ぶので、選手写真の手がかり（teamNameKey）が miyazaki の選手だけ
  const reserve = firstOf(rows, n => /reserve-members/.test(cls(n)));
  const bench = findAll(rows, reserve, n => isEl(n) && /^\/player\/\d+/.test(n[3].href || ''))
    .filter(n => findAll(rows, n[3], x => x.teamNameKey === 'miyazaki').length)
    .map(n => findAll(rows, n[3], x => /item__name/.test(cls(x)))[0]?.[3].children)
    .filter(x => typeof x === 'string');

  // チームスタッツ：シュート・枠内・支配率・パス成功率・CK・FK・オフサイド・ファウル・警告・退場（ホームの10個 → アウェイの10個）
  const at = t.indexOf('チームスタッツ');
  const block = at < 0 ? '' : t.slice(at, at + 400);
  const nums = block.match(/-?\d+(?:\.\d+)?/g) || [];
  const st = a => ({ shots: a[0], on: a[1], poss: a[2], yc: a[8], rc: a[9] });
  const hs = st(nums.slice(0, 10)),
    as = st(nums.slice(10, 20));
  const pick = rx => (t.match(rx) || [])[1] || '';
  const title = (html.match(/<title>([^<]*)/) || [])[1] || '';
  const J = {
    url: new URL(url).pathname.replace(/stats\/?$/, ''),
    date: (title.match(/(\d{4})年(\d+)月(\d+)日/) || [])
      .slice(1)
      .map(x => x.padStart(2, '0'))
      .join('-'),
    ha: homeIsMz ? 'H' : 'A',
    opponent: op.teamName,
    formation: mz.formation,
    starters: mz.players.map(p => `${p.id}:${p.positionX}:${p.positionY}`).join(' '),
    bench: bench.join('・'),
    ev,
    assists,
    att: pick(/入場者数\s*[:：]\s*([\d,]+)/).replace(/,/g, ''),
    weather: pick(/天候\s*[:：]\s*([^｜|\s]+)/),
    temp: pick(/気温\s*[:：]\s*([\d.]+)/),
    mz: homeIsMz ? hs : as,
    op: homeIsMz ? as : hs,
  };
  const bad = checkMatch(J);
  if (bad.length)
    throw new Error('記録がそろっていない：' + bad.join('・') + '（試合の直後か、ページの作りが変わった）');
  return J;
};
// そろっていない・つじつまが合わないところ（まちがった記録を書き込まないため）
export const checkMatch = J => {
  const bad = [],
    n = k => J.ev.filter(e => e.split('|')[2] === 'M' && e.split('|')[3] === k).length;
  if (!/^\d{4}-\d\d-\d\d$/.test(J.date)) bad.push('日付');
  if (J.starters.split(' ').length !== 11) bad.push('先発11人');
  if (!J.bench) bad.push('控え');
  if (n('in') !== n('out')) bad.push('交代の数');
  if (!J.att) bad.push('観客数');
  if (!J.weather || !J.temp) bad.push('天候・気温');
  if ([J.mz, J.op].some(s => Object.values(s).some(v => v === undefined))) bad.push('チームスタッツ');
  else if (Math.abs(Number(J.mz.poss) + Number(J.op.poss) - 100) > 1) bad.push('支配率の合計');
  return bad;
};

// ---- 順位 ----
// 今の順位と、宮崎より試合数が少ないクラブが追いつける場合の「いちばん下の順位」
export const parseStandings = html => {
  const t = visibleText(html);
  const table = [
    ...t.matchAll(/(?<!\S)(\d{1,2}) (\S+) (\S+) (\d+) (\d+) (\d+) (\d+) (\d+) (\d+) (\d+) ([-−+]?\d+)(?!\S)/g),
  ].map(m => ({ rank: +m[1], club: m[2], pts: +m[4], played: +m[5] }));
  const me = table.find(c => c.club.includes(MZ));
  if (!me || table.length < 18) throw new Error('順位表が読めない（ページの作りが変わった）');
  const behind = table.filter(c => c.played < me.played);
  const threats = behind.filter(c => c.rank > me.rank && c.pts + 3 * (me.played - c.played) >= me.pts);
  return { ...me, behind: behind.map(c => c.club), lowest: me.rank + threats.length };
};

// ---- 実行 ----
const get = async url => {
  const r = await fetch(url, { signal: AbortSignal.timeout(40000) }).catch(e => {
    throw new Error(
      `${url} につながらない（${e.cause?.code || e.message}）。クラウドなら、通信の許可に www.jleague.jp が入っているか確かめる`,
    );
  });
  if (!r.ok)
    throw new Error(
      `${url} が開けない（${r.status}）。クラウドなら、通信の許可に www.jleague.jp が入っているか確かめる`,
    );
  return r.text();
};
const main = async () => {
  const R = Number(process.argv[2]);
  if (!R) throw new Error('使い方：node tools/fetch_match.mjs <節> [試合ページの URL]');
  const fx = fs
    .readFileSync('src/data/fixtures.csv', 'utf8')
    .split('\n')
    .map(l => l.split(','))
    .find(c => Number(c[0]) === R);
  if (!fx) throw new Error(`fixtures.csv に第${R}節がない`);
  let url = process.argv[3];
  if (!url) {
    const day = fx[1].slice(5).replace('-', '');
    const ids = [
      ...new Set(
        (await get(`${SITE}/club/miyazaki/day/`)).match(new RegExp(`/match/j2/\\d{4}/${day}\\d{2}(?!\\d)`, 'g')),
      ),
    ];
    if (ids.length !== 1) throw new Error(`第${R}節（${fx[1]}）の試合ページが見つからない。URL を後ろに付けて打つ`);
    url = `${SITE}${ids[0]}/`;
  }
  const u = new URL(url);
  if (u.origin !== SITE || !/^\/match\/j2\/\d{4}\/\d{6}\//.test(u.pathname + '/'))
    throw new Error(`Jリーグ公式の試合ページの URL ではない：${url}`);
  const page = `${SITE}${u.pathname.match(/^\/match\/j2\/\d{4}\/\d{6}/)[0]}/stats/`;
  const J = parseMatch(await get(page), page);
  if (J.date !== fx[1]) throw new Error(`日付が日程とちがう：ページ ${J.date}・fixtures.csv ${fx[1]}`);
  fs.mkdirSync('private/matches', { recursive: true });
  fs.writeFileSync(`private/matches/${R}.json`, JSON.stringify(J) + '\n');
  console.log(`private/matches/${R}.json に保存しました\n${JSON.stringify(J)}`);

  const s = parseStandings(await get(`${SITE}/standings/j2/`));
  console.log(`順位：${s.rank}位（勝ち点${s.pts}・${s.played}試合）`);
  if (s.played !== R)
    console.log(`注意：順位表の試合数（${s.played}）が節（${R}）とちがう。まだ反映されていないか、延期の試合がある`);
  if (s.behind.length)
    console.log(`暫定：試合が残っているクラブ ${s.behind.join('・')}／下がりうるいちばん下は ${s.lowest}位`);
  console.log(
    `次に：node tools/apply_match.mjs ${R} --rank ${s.rank}${s.behind.length ? ` --pending <残り試合の日付>:${s.lowest}` : ''} --video <DAZN Japan の動画の URL>`,
  );
};
if (import.meta.url === pathToFileURL(process.argv[1] || '').href)
  main().catch(e => {
    console.error(e.message);
    process.exit(1);
  });
