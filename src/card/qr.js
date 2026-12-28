// QR を作る：URL の部分は普通の文字、中身は英数字モード（小さくなる）で入れる。外のサービスは使わない
/** @returns {{ n:number, d:string }} n＝1辺のマス数、d＝SVG の path（黒いマス） */
export function makeQr(qrcode, prefix, payload) {
  let q;
  for (const level of ['M', 'L']) {
    q = qrcode(0, level);
    q.addData(prefix, 'Byte');
    q.addData(payload, 'Alphanumeric');
    q.make();
    if (q.getModuleCount() <= 65) break; // 小さければ汚れに強い M、大きいときは1マスを大きくできる L
  }
  const n = q.getModuleCount();
  let d = '';
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++)
      if (q.isDark(y, x)) {
        let w = 1;
        while (x + w < n && q.isDark(y, x + w)) w++;
        d += `M${x + 4} ${y + 4}h${w}v1h-${w}z`;
        x += w - 1;
      }
  return { n, d };
}
