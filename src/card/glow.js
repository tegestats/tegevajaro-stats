// 交換した人数で変わる、カードの光。人数の区切り・色・きらきらの数を変えるときは、ここだけを直す
// はじめは次がすぐ来て、だんだん間があく。最後は1000人（長く楽しめるように。100人はすぐ届きそうなため）
// 色は、本物のユニフォームの4色：1st のピンク・1st GK の黄色・2nd の白・2nd GK の水色。ピンクはどの段階にも入れて、主役の色を変えていく（ひと目でちがいがわかるように）
// 緑・虹色は使わない（ほかのチームの色に見える）。黄色は、金色に見えないように明るいレモン色にする
// [人数, 枠と面の5色（1つめが、まわりの光・光の筋の色）, 粒の2色（ほかに白が入る）]
const STEPS = [
  [1, ['#FA7CC8', '#FFC2E4', '#F98FD0', '#FFD3EB', '#FA7CC8'], ['#EE2E9F', '#F765BC']], // はじめての交換で、はっきりピンクに光る
  [3, ['#FFA6D9', '#FFFFFF', '#F43FAE', '#FFFFFF', '#FFC2E4'], ['#F03DB4', '#F58FCB']], // 2nd の白に、ピンクのしま
  [10, ['#D9128A', '#EE2E9F', '#D9128A', '#F765BC', '#B80F74'], ['#B80F74', '#FF4FB8']], // 1st の濃いピンク
  [30, ['#EE2E9F', '#FFFFFF', '#EE2E9F', '#FFFFFF', '#F765BC'], ['#D9128A', '#F765BC']], // ピンクと白のしま
  [50, ['#F03DB4', '#FFE94A', '#FF8FD0', '#FFF6B0', '#F03DB4'], ['#F03DB4', '#FFD91A']], // ピンクに黄色
  [100, ['#FFD91A', '#FFF6B0', '#FFE94A', '#FF8FD0', '#FFE94A'], ['#EE2E9F', '#FFC800']], // 1st GK の黄色が主役
  [200, ['#F03DB4', '#7FD6F7', '#FF8FD0', '#D3F2FF', '#F03DB4'], ['#F03DB4', '#4FC0EE']], // ピンクに水色
  [300, ['#4FC0EE', '#D3F2FF', '#7FD6F7', '#FF8FD0', '#7FD6F7'], ['#EE2E9F', '#2FAEE4']], // 2nd GK の水色が主役
  [500, ['#EE2E9F', '#FFE94A', '#FFFFFF', '#5CC8F2', '#FF8FD0'], ['#EE2E9F', '#FFC800']], // 3色がそろう
  [1000, ['#E8108F', '#FFDF1F', '#FFFFFF', '#38B8EE', '#FF4FB8'], ['#E8108F', '#FFD000']], // 4色ぜんぶ、いちばん濃く
];
export const GLOW_LINES = STEPS.map(x => x[0]);
/** まだ交換していない自分のカード（0人）：2nd の白のような、ほとんど白のカード。きらきらも2つだけにして、1人めの変化がはっきりわかるようにする */
export const ZERO = ['#F9D5E7', '#FFFFFF', '#FDEBF4', '#FFFFFF', '#F9D5E7'];
/** 人からもらったカードの色 */
export const BASE = ['#F9A8D8', '#FDE3F3', '#F6BDEB', '#FFF6FB', '#FBC6E4'];
/** 人数 → 何番目の光か（0＝まだ交換していない） */
export const glowOf = n => GLOW_LINES.filter(x => n >= x).length;
/** 次の光まで、あと何人か（最後まで来ていたら 0） */
export const toNext = n => (GLOW_LINES.find(x => x > n) ?? n) - n;
/** その光の5色（0 のときは null：自分のカードは ZERO、人のカードは BASE） */
export const foilOf = g => STEPS[g - 1]?.[1] || null;
/** きらきらの粒の色：[その段階の1色め, 2色め, 白] */
export const sparkColors = g => [...STEPS[g - 1][2], '#FFFFFF'];
/** きらきらの粒：[横, 縦, 大きさ, 色（sparkColors の何番めか）] の列。場所はカードの 63.5×89mm の中。いつも同じ並びなので、画面とポスト用の画像でそろう。段階が進むと、前の粒はそのままで、数が増えて大きくなる */
export function sparksOf(g) {
  let seed = 20260; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647, out = [];
  while (g && out.length < g * 9 + 6) {
    const x = 6 + rnd() * 51.5, y = 6 + rnd() * 77, z = rnd(), c = Math.floor(rnd() * 3);
    if (Math.hypot((x - 31.75) / 25, (y - 31) / 16) > 1 && !(y < 11 && x > 17 && x < 47)) out.push([x, y, (1.1 + z * z * 3.2) * (1 + g * 0.06), c]);   // 名前とサイン・いちばん上の文字の上には置かない
  }
  return out;
}
/** 枠の上のきらきら（半分の段階から）。[横, 縦, 大きさ] */
export const rimOf = g => [[1.2, 12, 5], [62.3, 24, 6], [48, 1.2, 5], [14, 87.8, 6], [62.3, 66, 5], [1.2, 50, 6], [22, 1.2, 4], [44, 87.8, 5], [62.3, 46, 4], [1.2, 74, 5]].slice(0, Math.max(0, g - 4) * 2).map(([x, y, z]) => [x, y, z * (0.6 + g * 0.05)]);
/** カードに光を付ける。色は変数で渡し、見え方は cardface.css の .cdc-g で決める */
export function putGlow(el, g) {
  const foil = foilOf(g); if (g === 0) el.classList.add('cdc-g0'); if (!foil) return el;
  el.classList.add('cdc-g'); if (g >= 5) el.classList.add('cdc-g5'); if (g === GLOW_LINES.length) el.classList.add('cdc-gmax');
  for (const [k, v] of [['--foil', foil.join(', ')], ['--f0', foil[0]], ['--f1', sparkColors(g)[0]], ['--f2', sparkColors(g)[1]], ['--lv', g], ['--ray', `${foil[0]}38`], ['--halo', `${foil[0]}70`]]) el.style.setProperty(k, v);
  return el;
}
