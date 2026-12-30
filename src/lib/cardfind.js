// カード帳の中を探す・しぼる・並べる（スマホの中だけで計算する。サーバーには何も送らない）
import { dateOf } from './cardcore.js';

/**
 * 選手のほかに、推しに選べる人。背番号はないので no は 0。mark はシャツに描く絵（src/card/view.js の MARKS）
 * id は、Jリーグの選手番号（7けた）とも箱推し（0）とも重ならない小さい数。保存ずみのカードが使うので、変えない・使い回さない（監督が替わったら、新しい id で足す）
 */
export const OTHERS = [
  { id: 1, no: 0, name: 'ジャーロくん', yo: 'じゃーろくん', mark: 'dog' },
  { id: 2, no: 0, name: '大熊 裕司監督', yo: 'おおくまかんとく 大熊監督', mark: 'cap' },
];

/** くらべるために字をそろえる：全角と半角・大文字と小文字・カタカナとひらがな */
export const norm = x => x.normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
const daysOf = f => [...new Set([f.day, f.first].filter(Boolean))];   // 会った日：最近の日と、はじめての日
const monthOf = day => dateOf(day).slice(0, 7);
/**
 * 1枚を、探せる形にする。o：{ player(id), match(day), style(番号か文字) }
 * 選手は、漢字・よみ・ローマ字・背番号のどれでも探せる
 */
export function indexCard(k, f, { player, match, style }) {
  const p = f.oshi?.id ? player(f.oshi.id) : null, days = daysOf(f), ms = days.map(match).filter(Boolean), s = style(f.style);
  return { k, f, style: s, no: f.oshi?.id ? (p?.no ?? f.oshi.no) || null : null,
    dates: days.map(d => dateOf(d).split('-').map(Number)), months: days.map(monthOf), opps: ms.map(m => m.opp),
    text: norm([f.name, f.memo, f.bio, s, f.oshi && (p?.name || (f.oshi.id ? '' : '箱推し')), p?.name.replace(/[\s　]/g, ''), p?.yo, ...ms.map(m => `${m.opp}戦 ${m.ha === 'H' ? 'ホーム' : 'アウェイ'}`)].filter(Boolean).join('\n')) };
}
/** 言葉1つが合うか。「26番」は背番号、「12月」「12/5」「2026/12」「2026年」は会った日、ほかは書いてあること全部から */
function hit(x, w) {
  let m;
  if (x.text.includes(w)) return true;
  if ((m = /^(?:背番号)?(\d{1,2})番?$/.exec(w))) return x.no === Number(m[1]);
  if ((m = /^(\d{1,2})月$/.exec(w))) return x.dates.some(d => d[1] === Number(m[1]));
  if ((m = /^(\d{4})年?$/.exec(w))) return x.dates.some(d => d[0] === Number(m[1]));
  const n = w.replace(/[年月]/g, '/').replace(/[日/]$/, '');
  if (!/^\d+(?:\/\d+){1,2}$/.test(n)) return false;
  const v = n.split('/').map(Number), from = v[0] > 31 ? 0 : 1;   // 年から書いたか、月から書いたか
  return x.dates.some(d => v.every((a, i) => d[from + i] === a));
}
export const NO_FILTER = { q: '', oshi: '', month: '', opp: '', style: '', again: false, same: false, memo: false, sort: 'new' };
/** しぼりこみに使っている条件の数（検索の言葉と並び順は数えない） */
export const filterCount = c => ['oshi', 'month', 'opp', 'style', 'again', 'same', 'memo'].filter(k => c[k]).length;
const oshiKey = f => (f.oshi ? String(f.oshi.id) : '');
/** 選べるもの：いま持っているカードにあるものだけ */
export function choices(list) {
  const u = (get, sort) => [...new Set(list.flatMap(get).filter(x => x !== '' && x !== undefined))].sort(sort);
  const no = new Map(list.map(x => [oshiKey(x.f), x.no ?? 999]));
  return { oshi: u(x => [oshiKey(x.f)], (a, b) => no.get(a) - no.get(b)), month: u(x => x.months, (a, b) => (a < b ? 1 : -1)), opp: u(x => x.opps, (a, b) => a.localeCompare(b, 'ja')), style: u(x => [x.style], (a, b) => a.localeCompare(b, 'ja')) };
}
const SORT = {
  new: (a, b) => b.f.day - a.f.day,
  old: (a, b) => (a.f.first || a.f.day) - (b.f.first || b.f.day),
  met: (a, b) => (b.f.met || 1) - (a.f.met || 1) || b.f.day - a.f.day,
  name: (a, b) => norm(a.f.name).localeCompare(norm(b.f.name), 'ja'),
  no: (a, b) => (a.no ?? (a.f.oshi ? 100 : 101)) - (b.no ?? (b.f.oshi ? 100 : 101)),   // 背番号のない推し・推しなしは最後
};
/** 条件に全部合うカードを、選んだ順に。言葉は、空白で区切ると全部に合うもの */
export function findCards(list, c) {
  const words = norm(c.q).split(/\s+/).filter(Boolean);
  return list.filter(x => (!c.oshi || oshiKey(x.f) === c.oshi) && (!c.month || x.months.includes(c.month)) && (!c.opp || x.opps.includes(c.opp)) && (!c.style || x.style === c.style)
    && (!c.again || x.f.met) && (!c.same || x.f.sameOshi) && (!c.memo || x.f.memo) && words.every(w => hit(x, w))).sort(SORT[c.sort] || SORT.new);
}

// 背番号あつめの色：その選手を推している人（いま持っているカード）の数で、10段階に濃くなる。最後は100人。色は card.css の .cd-z1〜10
export const OSHI_LINES = [1, 2, 3, 5, 10, 20, 30, 50, 70, 100];
export const oshiLevel = n => OSHI_LINES.filter(x => n >= x).length;
