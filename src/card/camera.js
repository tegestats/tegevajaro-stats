// カメラで相手のQRを読む。映像は、このスマホの中でQRを探すためだけに使う（残さない・送らない）
// iPhone のブラウザにはQRを読む機能がないので、部品（jsqr）で探す。部品は、ボタンを押したときにだけ読みこむ
const SIDE = 900, EVERY = 120;   // 探すときの絵の大きさ（交換用のQRは最大81マスと細かいので、大きめに）・間隔（ミリ秒）
/** 読んだ文字 → 交換用のQRの中身（# のあとの X…）。ほかのサイト・ほかのQRなら空 */
export function cardQr(text, page) {
  let u; try { u = new URL(text); } catch { return ''; }
  const here = new URL(page), path = x => x.pathname.replace(/\/$/, '');
  return u.origin === here.origin && path(u) === path(here) && /^#X[A-Z2-7]{15,6000}$/.test(u.hash) ? u.hash.slice(2) : '';
}
const why = e => (e?.name === 'NotAllowedError' ? 'カメラが許可されていません。スマホの設定で、このサイトのカメラを許可してください' : 'カメラを使えませんでした');
/**
 * video に映しながら探す。見つかった文字は found へ渡し、true が返ったら終わる。戻り値はカメラを止める関数
 */
export function watchQr(video, found, failed) {
  let stream = null, timer = 0, off = false;
  const stop = () => { off = true; clearTimeout(timer); stream?.getTracks().forEach(t => t.stop()); video.srcObject = null; };
  (async () => {
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('no camera');
      const read = import('jsqr');
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
      if (off) { stop(); return; }   // 許可を待つあいだに閉じた
      video.srcObject = stream; await video.play();
      const m = await read, jsQR = m.default?.default || m.default, cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true });
      const look = () => {
        if (off) return;
        const w = video.videoWidth, hi = video.videoHeight, side = Math.min(w, hi);
        if (side) {   // 画面の四角に見えている真ん中だけを探す
          const n = Math.min(SIDE, side); if (cv.width !== n) cv.width = cv.height = n;
          g.drawImage(video, (w - side) / 2, (hi - side) / 2, side, side, 0, 0, n, n);
          const r = jsQR(g.getImageData(0, 0, n, n).data, n, n, { inversionAttempts: 'dontInvert' });
          if (r?.data && found(r.data)) { stop(); return; }
        }
        timer = setTimeout(look, EVERY);
      };
      look();
    } catch (e) { if (off) return; stop(); failed(why(e)); }
  })();
  return stop;
}
