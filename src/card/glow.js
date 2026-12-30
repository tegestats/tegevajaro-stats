// 交換した人数で変わる、カードの光。人数の区切り・色・きらきらの数を変えるときは、ここだけを直す
// はじめは次がすぐ来て、だんだん間があく。最後は1000人（長く楽しめるように。100人はすぐ届きそうなため）
// 色は、どの段階もブーゲンビリアのピンク（1stユニフォームの、濃いピンク・うすいピンク・白）だけ。青・緑などは、ほかのチームの色に見えるので使わない（金色も使わない）
// 段階が進むほど、ピンクが濃く、白との差がはっきりして、きらきらの粒が増える
export const GLOW_LINES = [1, 3, 10, 30, 50, 100, 200, 300, 500, 1000];
const mix = (a, b, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('').toUpperCase();
/** はじめのカード・人からもらったカードの色 */
export const BASE = ['#F9A8D8', '#FDE3F3', '#F6BDEB', '#FFF6FB', '#FBC6E4'];
// それぞれの場所の色を、[1人のとき, 1000人のとき] の間で少しずつ変える。1つめが、きらきら・まわりの光にも使う代表の色
const ENDS = [['#F78ACB', '#D9128A'], ['#FCDDF0', '#FFFFFF'], ['#F5A6E0', '#F03DB4'], ['#FFF3FA', '#FFE0F3'], ['#F99FD3', '#E85FD0']];
/** 人数 → 何番目の光か（0＝まだ交換していない） */
export const glowOf = n => GLOW_LINES.filter(x => n >= x).length;
/** 次の光まで、あと何人か（最後まで来ていたら 0） */
export const toNext = n => (GLOW_LINES.find(x => x > n) ?? n) - n;
/** その光の5色（0 のときは null：BASE のまま） */
export const foilOf = g => (g >= 1 && g <= GLOW_LINES.length ? ENDS.map(([a, b]) => mix(a, b, (g - 1) / (GLOW_LINES.length - 1))) : null);
/** きらきらの粒：[横, 縦, 大きさ, 色（0＝濃いピンク、1＝白）] の列。場所はカードの 63.5×89mm の中。いつも同じ並びなので、画面とポスト用の画像でそろう。段階が進むと、前の粒はそのままで、数が増えて大きくなる */
export function sparksOf(g) {
  let seed = 20260; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647, out = [];
  while (out.length < g * 9) {
    const x = 6 + rnd() * 51.5, y = 6 + rnd() * 77, z = rnd(), c = rnd() < 0.45 ? 1 : 0;
    if (Math.hypot((x - 31.75) / 25, (y - 31) / 16) > 1 && !(y < 11 && x > 17 && x < 47)) out.push([x, y, (1.1 + z * z * 3.2) * (1 + g * 0.06), c]);   // 名前とサイン・いちばん上の文字の上には置かない
  }
  return out;
}
/** 枠の上のきらきら（半分の段階から）。[横, 縦, 大きさ] */
export const rimOf = g => [[1.2, 12, 5], [62.3, 24, 6], [48, 1.2, 5], [14, 87.8, 6], [62.3, 66, 5], [1.2, 50, 6], [22, 1.2, 4], [44, 87.8, 5], [62.3, 46, 4], [1.2, 74, 5]].slice(0, Math.max(0, g - 4) * 2).map(([x, y, z]) => [x, y, z * (0.6 + g * 0.05)]);
/** カードに光を付ける。色は変数で渡し、見え方は cardface.css の .cdc-g で決める */
export function putGlow(el, g) {
  const foil = foilOf(g); if (!foil) return el;
  el.classList.add('cdc-g'); if (g >= 5) el.classList.add('cdc-g5'); if (g === GLOW_LINES.length) el.classList.add('cdc-gmax');
  for (const [k, v] of [['--foil', foil.join(', ')], ['--f1', foil[0]], ['--lv', g], ['--ray', `${foil[0]}38`], ['--halo', `${foil[0]}70`]]) el.style.setProperty(k, v);
  return el;
}
