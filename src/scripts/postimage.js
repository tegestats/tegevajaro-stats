// 指で操作する端末か（スマホ・タブレット）。スタメン予想の「画像でポスト」で、共有メニューを使うかどうかに使う
export const touch = matchMedia('(pointer: coarse)').matches;
