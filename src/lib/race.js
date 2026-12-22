// 得点レース：第1節から今までの積み上げを、節ごとの順位にする計算。ビルドとブラウザで共用
// 得点だけでなく「節と名前」の記録ならなんでも使える（アシストは、節ごとの記録ができたら events に渡す）

/**
 * ページに入れる小さなデータを作る（名前は番号にして軽くする）
 * @param {{ events: {round: string|number, name: string}[], rounds: (string|number)[], rows: {name: string, display: string}[], unit: string, top?: number, nos?: Map<string, string> }} o
 *   events＝1点（1回）ごとの記録、rounds＝終わった節、nos＝名前と背番号（渡すと行に背番号も出す）、rows＝今のランキング（並びも、同じ数のときの順番もこれに合わせる）
 */
export function raceData({ events, rounds, rows, unit, top = 5, nos }) {
  const names = rows.map(r => r.name);
  const rs = [...new Set(rounds.map(Number))].sort((a, b) => a - b);
  const data = { unit, top, rounds: rs, names, fin: rows.map(r => r.display),
    steps: rs.map(r => events.filter(e => Number(e.round) === r).map(e => names.indexOf(e.name)).filter(i => i >= 0)) };
  // 一度も上位に入らない人は、動かす行を作らないので外す
  const seen = new Set(rs.flatMap((_, i) => raceAt(data, i).map(x => x.i)));
  const keep = names.map((_, i) => i).filter(i => seen.has(i)), to = new Map(keep.map((i, k) => [i, k]));
  return { ...data, ...(nos ? { nos: keep.map(i => nos.get(names[i]) || '') } : {}), names: keep.map(i => names[i]), fin: keep.map(i => data.fin[i]), steps: data.steps.map(s => s.filter(i => to.has(i)).map(i => to.get(i))) };
}

/** k 番目の節が終わったときの上位（i＝名前の番号、n＝数、rank＝順位。同じ数は同じ順位） */
export function raceAt(data, k) {
  const n = data.names.map(() => 0);
  for (const s of data.steps.slice(0, k + 1)) for (const i of s) n[i]++;
  const all = n.map((v, i) => ({ i, n: v })).filter(x => x.n).sort((a, b) => b.n - a.n || a.i - b.i);
  return all.map(x => ({ ...x, rank: all.findIndex(y => y.n === x.n) + 1 })).slice(0, data.top);
}
