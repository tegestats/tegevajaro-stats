// スタメン予想（予想のページ /yosou/ の上）：フォーメーションの形・名前の短縮・リンク（#以降）への書き出し／読み込み・ポスト文
// ページ（ビルド時）とブラウザ（src/scripts/myxi.js）の両方で使う

// フォーメーション：後ろ（GK）から前へ、行ごとに左から右の役割。
// 色分けのグループは行で決める：先頭の行＝GK、2行目＝DF、最後の行＝FW、そのあいだ＝MF
export const FORMATIONS = [
  { id: '4-4-2', rows: [['GK'], ['左SB', 'CB', 'CB', '右SB'], ['左SH', 'CM', 'CM', '右SH'], ['FW', 'FW']] },
  {
    id: '4-2-3-1',
    rows: [['GK'], ['左SB', 'CB', 'CB', '右SB'], ['ボランチ', 'ボランチ'], ['左SH', 'トップ下', '右SH'], ['CF']],
  },
  { id: '4-3-3', rows: [['GK'], ['左SB', 'CB', 'CB', '右SB'], ['アンカー'], ['IH', 'IH'], ['左WG', 'CF', '右WG']] },
  { id: '4-1-4-1', rows: [['GK'], ['左SB', 'CB', 'CB', '右SB'], ['アンカー'], ['左SH', 'IH', 'IH', '右SH'], ['CF']] },
  {
    id: '3-4-2-1',
    rows: [['GK'], ['CB', 'CB', 'CB'], ['左WB', 'ボランチ', 'ボランチ', '右WB'], ['シャドー', 'シャドー'], ['CF']],
  },
  {
    id: '3-5-2',
    rows: [['GK'], ['CB', 'CB', 'CB'], ['左WB', 'ボランチ', 'ボランチ', '右WB'], ['トップ下'], ['FW', 'FW']],
  },
  { id: '3-4-3', rows: [['GK'], ['CB', 'CB', 'CB'], ['左WB', 'ボランチ', 'ボランチ', '右WB'], ['左WG', 'CF', '右WG']] },
  { id: '5-3-2', rows: [['GK'], ['左WB', 'CB', 'CB', 'CB', '右WB'], ['CM', 'CM', 'CM'], ['FW', 'FW']] },
  { id: '5-4-1', rows: [['GK'], ['左WB', 'CB', 'CB', 'CB', '右WB'], ['左SH', 'ボランチ', 'ボランチ', '右SH'], ['CF']] },
];
export const BENCH_MAX = 9;
export const formLabel = id => (FORMATIONS.find(x => x.id === id) || {}).label || id;
export const GROUPS = ['GK', 'DF', 'MF', 'FW'];

/** フォーメーションの枠（11個）：{ role, group, row, col, n（その行の人数） }。並びは後ろの行から、行の中は左から */
export function slotsOf(id) {
  const f = FORMATIONS.find(x => x.id === id) || FORMATIONS[0];
  const last = f.rows.length - 1;
  return f.rows.flatMap((row, r) =>
    row.map((role, c) => ({
      role,
      row: r,
      col: c,
      n: row.length,
      group: r === 0 ? 'GK' : r === 1 ? 'DF' : r === last ? 'FW' : 'MF',
    })),
  );
}

/** 苗字だけ。同じ苗字が2人以上いるときだけフルネーム（空白は詰める） */
export function shortNames(names) {
  const fam = n => n.split(' ')[0];
  const cnt = {};
  names.forEach(n => {
    cnt[fam(n)] = (cnt[fam(n)] || 0) + 1;
  });
  return new Map(names.map(n => [n, cnt[fam(n)] > 1 ? n.replace(/\s+/g, '') : fam(n)]));
}

/**
 * 形を変えたときの入れなおし：同じグループの人は前の並び順のまま新しい枠へ。
 * あふれた人は、空いている枠に前から順に入れる（だれも消えない）
 * @param {(string|null)[]} xi 前の枠ごとの選手（名前か null）
 */
export function refit(oldId, newId, xi) {
  const os = slotsOf(oldId),
    ns = slotsOf(newId);
  const pool = {};
  const rest = [];
  os.forEach((s, i) => {
    if (xi[i]) (pool[s.group] ||= []).push(xi[i]);
  });
  const out = ns.map(s => (pool[s.group] && pool[s.group].length ? pool[s.group].shift() : null));
  GROUPS.forEach(g => rest.push(...(pool[g] || [])));
  return out.map(x => x || rest.shift() || null);
}

/** 試合のスタメン（lineups.csv の1試合分）を、同じ形の枠の並びにする。形がないか人数が合わなければ null */
export function fromLineup(rows) {
  if (!rows.length) return null;
  const id = rows[0].formation;
  const f = FORMATIONS.find(x => x.id === id);
  if (!f) return null;
  const byLine = [];
  rows.forEach(r => (byLine[Number(r.line)] ||= []).push(r));
  const lines = byLine
    .filter(Boolean)
    .map(l => l.sort((a, b) => Number(String(a.slot).split('-')[0]) - Number(String(b.slot).split('-')[0])));
  if (lines.length !== f.rows.length || lines.some((l, i) => l.length !== f.rows[i].length)) return null;
  return { f: id, xi: lines.flat().map(r => r.name) };
}

/** 枠のはじめの位置（ピッチの左上を 0、右下を 100 とした %）：行の中は等間隔、前の行（FW）が上 */
export function defaultPos(id) {
  const slots = slotsOf(id);
  const nRows = Math.max(...slots.map(s => s.row)) + 1;
  return slots.map(s => [
    Math.round(((s.col + 1) / (s.n + 1)) * 1000) / 10,
    Math.round((86 - ((86 - 12) * s.row) / (nRows - 1)) * 10) / 10,
  ]);
}
/** 動かした位置の範囲（名前の札がピッチからはみ出さない） */
export const clampPos = ([x, y]) => [
  Math.min(94, Math.max(6, Math.round(x))),
  Math.min(88, Math.max(5, Math.round(y))),
];

/** リンクの # 以降（背番号で書く）。f=形 / p=枠ごとの背番号（空きは 0）/ c=キャプテンの枠 / b=控えの背番号 */
export function encodeHash(st, noOf) {
  const q = new URLSearchParams();
  q.set('f', st.f);
  q.set('p', st.xi.map(n => (n && noOf.get(n)) || 0).join('.'));
  if (st.c >= 0 && st.xi[st.c]) q.set('c', String(st.c));
  if (st.bench.length)
    q.set(
      'b',
      st.bench
        .map(n => noOf.get(n))
        .filter(Boolean)
        .join('.'),
    );
  // m=動かした枠だけ「枠_x_y」（% の整数）
  const m = (st.pos || []).map((p, i) => (p ? `${i}_${p[0]}_${p[1]}` : '')).filter(Boolean);
  if (m.length) q.set('m', m.join('.'));
  if (st.opp) q.set('o', st.opp); // 対戦相手（略称）
  return q.toString();
}
export function decodeHash(hash, nameOf) {
  const q = new URLSearchParams(String(hash || '').replace(/^#/, ''));
  const f = q.get('f');
  if (!f || !FORMATIONS.some(x => x.id === f)) return null;
  const used = new Set();
  const pick = s => {
    const n = nameOf.get(String(Number(s)));
    if (!n || used.has(n)) return null;
    used.add(n);
    return n;
  };
  const xi = slotsOf(f).map((_, i) => pick((q.get('p') || '').split('.')[i] || '0'));
  const c = Number(q.get('c') ?? -1);
  const bench = (q.get('b') || '').split('.').filter(Boolean).map(pick).filter(Boolean).slice(0, BENCH_MAX);
  const pos = xi.map(() => null);
  (q.get('m') || '').split('.').forEach(t => {
    const [i, x, y] = t.split('_').map(Number);
    if (Number.isInteger(i) && i >= 0 && i < pos.length && Number.isFinite(x) && Number.isFinite(y))
      pos[i] = clampPos([x, y]);
  });
  return { f, xi, c: Number.isInteger(c) && xi[c] ? c : -1, bench, pos, opp: q.get('o') || '' };
}

/** 見出し：次節の相手（正式名）があれば「vs 〇〇」 */
export const titleOf = oppFull => (oppFull ? `vs ${oppFull}` : 'スタメン予想');

/** ポスト文（改行は flatPost で1行にする）。GK・DF・MF・FW ごとにフルネーム。キャプテンは（C）。st.round・st.oppFull は次節と相手 */
export function postLines(st, hashtags) {
  const slots = slotsOf(st.f);
  const short = { get: n => n.replace(/\s+/g, '') }; // フルネーム（ポスト文は空白を詰める）
  const by = {};
  slots.forEach((s, i) => {
    if (st.xi[i]) (by[s.group] ||= []).push(short.get(st.xi[i]) + (st.c === i ? '（C）' : ''));
  });
  const body = GROUPS.filter(g => by[g])
    .map(g => `${g} ${by[g].join('・')}`)
    .join(' / ');
  const head = `${st.round ? `第${st.round}節 ` : ''}${st.oppFull ? `${st.oppFull}戦の` : ''}スタメン予想`;
  return `${head}（${formLabel(st.f)}）\n${body}\n${hashtags}`;
}
