// にせの端末：パスキーを作って署名する（テストと、手元の速さの計測だけに使う）
import { b64u } from '../worker-card/src/webauthn.js';
const te = new TextEncoder(),
  sha = async b => new Uint8Array(await crypto.subtle.digest('SHA-256', b));
const cat = (...a) => Uint8Array.from(a.flatMap(x => [...x]));
const bs = b =>
  b.length < 24 ? [0x40 + b.length] : b.length < 256 ? [0x58, b.length] : [0x59, b.length >> 8, b.length & 255];
export async function fakeDevice(ORIGIN, RP) {
  const k = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const j = await crypto.subtle.exportKey('jwk', k.publicKey),
    un = s => Buffer.from(s, 'base64url'),
    id = crypto.getRandomValues(new Uint8Array(20));
  const cose = cat([0xa5, 1, 2, 3, 0x26, 0x20, 1, 0x21], bs(un(j.x)), un(j.x), [0x22], bs(un(j.y)), un(j.y));
  const cd = (type, challenge, o) =>
    te.encode(JSON.stringify({ type, challenge, origin: o.origin || ORIGIN, crossOrigin: false }));
  const ad = async (flags, n, o) => cat(await sha(te.encode(o.rp || RP)), [o.flags ?? flags, 0, 0, 0, n]);
  return {
    id: b64u(id),
    async create(ch, o = {}) {
      const data = cat(await ad(0x45, 0, o), new Uint8Array(16), [0, id.length], id, cose);
      const att = cat(
        [0xa3, 0x63],
        te.encode('fmt'),
        [0x64],
        te.encode('none'),
        [0x67],
        te.encode('attStmt'),
        [0xa0, 0x68],
        te.encode('authData'),
        bs(data),
        data,
      );
      return {
        id: b64u(id),
        type: 'public-key',
        response: { clientDataJSON: b64u(cd(o.type || 'webauthn.create', ch, o)), attestationObject: b64u(att) },
      };
    },
    async get(ch, o = {}) {
      const c = cd('webauthn.get', ch, o),
        a = await ad(5, o.n || 0, o);
      const s = new Uint8Array(
        await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, (o.key || k).privateKey, cat(a, await sha(c))),
      );
      const int = x => {
        let y = [...x];
        while (y.length > 1 && !y[0] && y[1] < 128) y.shift();
        if (y[0] > 127) y = [0, ...y];
        return [2, y.length, ...y];
      };
      const der = [...int(s.slice(0, 32)), ...int(s.slice(32))];
      return {
        id: b64u(id),
        type: 'public-key',
        response: {
          clientDataJSON: b64u(c),
          authenticatorData: b64u(a),
          signature: b64u(Uint8Array.from([0x30, der.length, ...der])),
        },
      };
    },
  };
}
