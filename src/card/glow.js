// 交換した人数で変わる、カードの光。人数の区切り・色を変えるときは、ここだけを直す
// はじめは次がすぐ来て、だんだん間があく。最後は1000人（長く楽しめるように。100人はすぐ届きそうなため）
// 色は虹の順に進み、最後に虹の全部がそろう（金色は使わない）。はじめの色が、きらきら・まわりの光にも使う代表の色
const STEPS = [
  [1, ['#FF3D9A', '#FFA3D1', '#FF6FB5', '#FFD0E6', '#FF85C2']], // ピンク
  [3, ['#FF7A4D', '#FFC1A6', '#FF9A73', '#FFDECF', '#FFAC8C']], // みかん
  [10, ['#B5D92B', '#E4F3A0', '#CBE75E', '#F1F9CF', '#D6EE80']], // 若葉
  [30, ['#27C777', '#A1EBC4', '#5CDB9B', '#D3F7E3', '#7FE4B1']], // 緑
  [50, ['#12C4C0', '#98ECE9', '#4FD9D5', '#CFF7F6', '#74E3E0']], // 青緑
  [100, ['#2BA4FF', '#A6D9FF', '#64BEFF', '#D5EDFF', '#86CDFF']], // 空色
  [200, ['#5468FF', '#B6C0FF', '#8391FF', '#DCE1FF', '#9DA8FF']], // 青
  [300, ['#A44BFF', '#D9B5FF', '#BD7DFF', '#ECDCFF', '#CB98FF']], // 紫
  [500, ['#FF3D9A', '#A44BFF', '#2BA4FF', '#A44BFF', '#FF85C2']], // 夕焼け（ピンク・紫・空色）
  [1000, ['#FF3D9A', '#FF8A4D', '#B5E03A', '#1FD1B0', '#5B7BFF']], // 虹の全部
];
export const GLOW_LINES = STEPS.map(x => x[0]);
/** 人数 → 何番目の光か（0＝まだ交換していない） */
export const glowOf = n => GLOW_LINES.filter(x => n >= x).length;
/** 次の光まで、あと何人か（最後まで来ていたら 0） */
export const toNext = n => (GLOW_LINES.find(x => x > n) ?? n) - n;
/** その光の5色（0 のときは null：はじめの、あわい虹色のまま） */
export const foilOf = g => STEPS[g - 1]?.[1] || null;
/** カードに光を付ける。色は変数で渡し、見え方は cardface.css の .cdc-g で決める */
export function putGlow(el, g) {
  const foil = foilOf(g); if (!foil) return el;
  el.classList.add('cdc-g'); if (g >= 5) el.classList.add('cdc-g5'); if (g === STEPS.length) el.classList.add('cdc-gmax');
  for (const [k, v] of [['--foil', foil.join(', ')], ['--f1', foil[0]], ['--lv', g], ['--ray', `${foil[0]}38`], ['--halo', `${foil[0]}70`]]) el.style.setProperty(k, v);
  return el;
}
