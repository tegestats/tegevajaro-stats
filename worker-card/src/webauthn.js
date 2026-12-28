// パスキー（WebAuthn）の確認。計算はすべて WebCrypto（Workers・Node 共通）に任せ、部品は足さない
// - 登録：チャレンジ・ドメイン（origin と rpId）・本人確認ずみの印（UV）を確かめて、公開鍵を取り出す
// - 開く：上に加えて、登録した公開鍵で署名を確かめる
// 対応する鍵：ES256（iPhone・Android・Mac）と RS256（Windows Hello）
const te = new TextEncoder();
export const b64u = b =>
  btoa(String.fromCharCode(...new Uint8Array(b)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
export function unb64u(s) {
  if (typeof s !== 'string' || s.length > 20000 || !/^[A-Za-z0-9_-]*$/.test(s)) throw new Error('b64');
  return Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
}
const sha = async b => new Uint8Array(await crypto.subtle.digest('SHA-256', b));
const eq = (a, b) => a.length === b.length && a.reduce((d, x, i) => d | (x ^ b[i]), 0) === 0;

// CBOR（パスキーの答えに出てくる形だけ）。[値, 次の位置] を返す
function cbor(b, i = 0, depth = 0) {
  if (depth > 6 || i >= b.length) throw new Error('cbor');
  const t = b[i] >> 5,
    a = b[i] & 31;
  i++;
  let n = a;
  if (a >= 24) {
    const k = { 24: 1, 25: 2, 26: 4 }[a];
    if (!k || i + k > b.length) throw new Error('cbor');
    n = 0;
    for (let j = 0; j < k; j++) n = n * 256 + b[i++];
  }
  if (t === 0) return [n, i];
  if (t === 1) return [-1 - n, i];
  if (t === 2 || t === 3) {
    if (i + n > b.length) throw new Error('cbor');
    const x = b.slice(i, i + n);
    return [t === 2 ? x : new TextDecoder().decode(x), i + n];
  }
  if (n > 64) throw new Error('cbor');
  if (t === 4) {
    const out = [];
    for (let j = 0; j < n; j++) {
      const [v, k] = cbor(b, i, depth + 1);
      out.push(v);
      i = k;
    }
    return [out, i];
  }
  if (t === 5) {
    const m = new Map();
    for (let j = 0; j < n; j++) {
      const [k, p] = cbor(b, i, depth + 1),
        [v, q] = cbor(b, p, depth + 1);
      m.set(k, v);
      i = q;
    }
    return [m, i];
  }
  throw new Error('cbor');
}

function client(cred, type, challenge, origin) {
  const raw = unb64u(cred.response.clientDataJSON),
    c = JSON.parse(new TextDecoder().decode(raw));
  if (c.type !== type || c.challenge !== challenge || c.origin !== origin || c.crossOrigin === true)
    throw new Error('client');
  return raw;
}
async function auth(data, rpId) {
  if (data.length < 37 || !eq(data.slice(0, 32), await sha(te.encode(rpId)))) throw new Error('rpId');
  const flags = data[32];
  if (!(flags & 1) || !(flags & 4)) throw new Error('uv'); // さわった・顔や指などで本人を確かめた、の両方
  return { flags, count: ((data[33] << 24) >>> 0) + (data[34] << 16) + (data[35] << 8) + data[36] };
}
/** 答えの中のチャレンジ（先に、こちらが出したものかどうかを確かめるため） */
export const challengeOf = cred => {
  try {
    return String(JSON.parse(new TextDecoder().decode(unb64u(cred.response.clientDataJSON))).challenge);
  } catch {
    return '';
  }
};

export async function verifyRegister(cred, { challenge, origin, rpId }) {
  try {
    if (cred.type !== 'public-key') throw new Error('type');
    client(cred, 'webauthn.create', challenge, origin);
    const [att] = cbor(unb64u(cred.response.attestationObject)),
      data = att.get('authData');
    const { flags, count } = await auth(data, rpId);
    if (!(flags & 0x40)) throw new Error('at');
    const n = (data[53] << 8) | data[54],
      id = data.slice(55, 55 + n);
    if (!n || n > 1023 || id.length !== n || b64u(id) !== cred.id) throw new Error('id');
    const [k] = cbor(data, 55 + n),
      alg = k.get(3);
    let jwk;
    if (alg === -7 && k.get(1) === 2 && k.get(-1) === 1)
      jwk = { kty: 'EC', crv: 'P-256', x: b64u(k.get(-2)), y: b64u(k.get(-3)) };
    else if (alg === -257 && k.get(1) === 3) jwk = { kty: 'RSA', n: b64u(k.get(-1)), e: b64u(k.get(-2)) };
    else throw new Error('alg');
    await importKey(alg, jwk);
    return { id: cred.id, alg, jwk, count };
  } catch {
    return null;
  }
}
const importKey = (alg, jwk) =>
  crypto.subtle.importKey(
    'jwk',
    jwk,
    alg === -7 ? { name: 'ECDSA', namedCurve: 'P-256' } : { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify'],
  );
// ES256 の署名は DER の形で届くので、WebCrypto の形（r と s を32バイトずつ）に直す
function derToRaw(d) {
  const out = new Uint8Array(64);
  let i = 2;
  if (d[0] !== 0x30 || d[1] !== d.length - 2) throw new Error('der');
  for (let k = 0; k < 2; k++) {
    if (d[i] !== 2) throw new Error('der');
    let x = d.slice(i + 2, i + 2 + d[i + 1]);
    i += 2 + d[i + 1];
    while (x.length > 32 && x[0] === 0) x = x.slice(1);
    if (!x.length || x.length > 32) throw new Error('der');
    out.set(x, 32 * k + 32 - x.length);
  }
  if (i !== d.length) throw new Error('der');
  return out;
}
/** key: { alg, jwk, count }。よければ新しい数え番号、だめなら null */
export async function verifyLogin(cred, key, { challenge, origin, rpId }) {
  try {
    if (cred.type !== 'public-key') throw new Error('type');
    const raw = client(cred, 'webauthn.get', challenge, origin);
    const data = unb64u(cred.response.authenticatorData),
      { count } = await auth(data, rpId);
    const h = await sha(raw),
      msg = new Uint8Array(data.length + 32);
    msg.set(data);
    msg.set(h, data.length);
    const sig = unb64u(cred.response.signature),
      k = await importKey(key.alg, key.jwk);
    const ok =
      key.alg === -7
        ? await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, k, derToRaw(sig), msg)
        : await crypto.subtle.verify('RSASSA-PKCS1-v1_5', k, sig, msg);
    if (!ok) return null;
    if ((count || key.count) && count <= key.count) return null; // 数え番号が戻った＝鍵が写された疑い
    return { count };
  } catch {
    return null;
  }
}
