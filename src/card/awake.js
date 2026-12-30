// QRを見せている間・カメラで読んでいる間だけ、スマホの画面が自動で消えないようにする。
// 対応していないスマホ・省電力モードでは、何も起きない（いつもどおり消える）
const LIMIT = 5 * 60000; // 開きっぱなしで電池を使わないように、5分まで
const why = new Map();
let lock = null,
  asking = false;
async function fit() {
  if (!why.size) {
    const l = lock;
    lock = null;
    await l?.release().catch(() => {});
    return;
  }
  if (lock || asking || document.hidden || !navigator.wakeLock) return;
  asking = true;
  try {
    const l = await navigator.wakeLock.request('screen');
    lock = l;
    l.addEventListener('release', () => {
      if (lock === l) lock = null;
    });
  } catch {
    /* 断られたら、いつもどおり */
  }
  asking = false;
  if (!why.size) fit(); // 頼んでいる間に、もう要らなくなった
}
export function letSleep(k) {
  if (!why.has(k)) return;
  clearTimeout(why.get(k));
  why.delete(k);
  fit();
}
export function stayOn(k) {
  clearTimeout(why.get(k));
  why.set(
    k,
    setTimeout(() => letSleep(k), LIMIT),
  );
  fit();
}
// 画面を離れるとスマホが止めるので、もどったら頼み直す
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) fit();
});
