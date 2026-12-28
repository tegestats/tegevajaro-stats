// テゲサポカードの電子署名（ECDSA P-256・WebCrypto）。カードごとに鍵の組を1つ作る
// 公開鍵（33バイトに縮めた形の16進66文字＝pub）が「同じ人」のしるし。秘密の鍵は QR に入れず、自分のカードと一緒に預けて引き継ぐ
const AL = { name: 'ECDSA', namedCurve: 'P-256' },
  SG = { name: 'ECDSA', hash: 'SHA-256' };
const un = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const b64 = b =>
  btoa(String.fromCharCode(...b))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
const hx = b => [...b].map(x => x.toString(16).padStart(2, '0')).join('');
const P = 2n ** 256n - 2n ** 224n + 2n ** 192n + 2n ** 96n - 1n,
  B = 0x5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604bn;
const pow = (a, e) => {
  let r = 1n;
  a %= P;
  while (e) {
    if (e & 1n) r = (r * a) % P;
    a = (a * a) % P;
    e >>= 1n;
  }
  return r;
};

export async function makeKeys() {
  const k = await crypto.subtle.generateKey(AL, true, ['sign', 'verify']),
    { x, y, d } = await crypto.subtle.exportKey('jwk', k.privateKey);
  return { x, y, d };
}
export const goodKeys = k => !!k && ['x', 'y', 'd'].every(n => /^[A-Za-z0-9_-]{43}$/.test(k[n] || ''));
export const pubOf = k => (un(k.y)[31] & 1 ? '03' : '02') + hx(un(k.x));
export const pubBytes = pub => pub.match(/../g).map(x => parseInt(x, 16));
export const isPub = s => /^0[23][0-9a-f]{64}$/.test(s || '');
function expand(pub) {
  const x = BigInt('0x' + pub.slice(2));
  if (x >= P) throw new Error('key');
  const r = (((((x * x) % P) * x - 3n * x + B) % P) + P) % P;
  let y = pow(r, (P + 1n) / 4n);
  if ((y * y) % P !== r) throw new Error('key');
  if ((y & 1n) !== BigInt(Number(pub[1]) & 1)) y = P - y;
  return {
    kty: 'EC',
    crv: 'P-256',
    x: b64(pubBytes(pub.slice(2))),
    y: b64(pubBytes(y.toString(16).padStart(64, '0'))),
  };
}
// ほかの用途の署名と混ざらないように、先頭に決まった言葉を付けて署名する
const msg = b => Uint8Array.from([...new TextEncoder().encode('tegesapo-card-qr|'), ...b]);
export async function sign(keys, body) {
  const k = await crypto.subtle.importKey(
    'jwk',
    { kty: 'EC', crv: 'P-256', x: keys.x, y: keys.y, d: keys.d },
    AL,
    false,
    ['sign'],
  );
  return new Uint8Array(await crypto.subtle.sign(SG, k, msg(body)));
}
export async function verify(pub, body, sig) {
  try {
    return await crypto.subtle.verify(
      SG,
      await crypto.subtle.importKey('jwk', expand(pub), AL, false, ['verify']),
      sig,
      msg(body),
    );
  } catch {
    return false;
  }
}
