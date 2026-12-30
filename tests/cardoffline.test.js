// 電波がないときの係（src/card/worker.js）：置いてよいものだけを置き、そろいを保つ
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const code = fs.readFileSync('src/card/worker.js', 'utf8'), O = 'https://t.example';
function start(site) {
  const kept = new Map(), on = {}, asked = [], net = { on: true };
  const res = (u, x) => ({ ok: x.status === 200, status: x.status, type: 'basic', redirected: !!x.redirected, body: x.body, clone() { return this; }, text: async () => x.body });
  const path = u => { const x = new URL(typeof u === 'string' ? u : u.url, O); return x.pathname + x.search; };
  const store = { match: async u => kept.get(path(u)), put: async (u, r) => void kept.set(path(u), r), keys: async () => [...kept.keys()].map(k => ({ url: O + k })), delete: async u => kept.delete(path(u)) };
  const g = { URL, Set, Map, Promise, Error, setTimeout, clearTimeout, Response: { redirect: u => ({ status: 302, to: u }) }, caches: { open: async () => store, keys: async () => ['tg-card-0', 'other'], delete: async k => { if (k === 'tg-card-1') kept.clear(); asked.push('drop ' + k); return true; } },
    fetch: async u => { const p = path(u); asked.push(p); if (!net.on) throw new TypeError('offline'); const x = site[p]; return res(u, x === undefined ? { status: 404, body: '' } : typeof x === 'string' ? { status: 200, body: x } : x); } };
  g.self = { location: new URL('/card/sw.js', O), skipWaiting() {}, registration: { unregister: async () => void asked.push('off') }, clients: { claim: async () => {} }, addEventListener: (k, f) => { on[k] = f; } };
  vm.runInNewContext(code, g);
  const fire = async (k, e = {}) => { const waits = []; let answer = null; on[k]({ ...e, waitUntil: p => waits.push(p), respondWith: p => { answer = p; } }); const r = answer && (await answer.catch(() => null)); await Promise.all(waits); return { took: !!answer, r }; };
  return { kept, asked, net, fire, open: p => fire('fetch', { request: { method: 'GET', mode: 'navigate', url: O + p } }), get: (p, o = {}) => fire('fetch', { request: { method: 'GET', mode: 'cors', url: O + p, ...o } }) };
}
const SITE = v => ({ '/card/': `v${v} <script src="/_astro/a.js?v=${v}"></script>`, '/card/guide/': `g${v} /_astro/a.js?v=${v}`, '/card/safety/': `s${v}`, [`/_astro/a.js?v=${v}`]: `import("./b.js?v=${v}")`, [`/_astro/b.js?v=${v}`]: 'new URL("/_astro/f.webp");import(`./q.js`)', '/_astro/f.webp': 'pic', '/_astro/q.js': `q${v}` });
test('電波なしで開く：画面と部品を置き、QRの中身（# より後ろ）は残さない', async () => {
  const w = start(SITE(1)); await w.fire('install');
  assert.deepEqual([...w.kept.keys()].sort(), ['/_astro/a.js?v=1', '/_astro/b.js?v=1', '/_astro/f.webp', '/_astro/q.js', '/card/', '/card/guide/', '/card/safety/']);
  w.net.on = false;
  assert.match((await w.open('/card/#XABCDEFG')).r.body, /^v1/); assert.equal((await w.get('/_astro/b.js?v=1')).r.body, SITE(1)['/_astro/b.js?v=1']); assert.equal((await w.get('/_astro/q.js')).r.body, 'q1');
  assert.ok(![...w.kept.keys()].some(k => /XABC/.test(k)));
});
test('新しくなったら、部品がそろってから入れかえ、古い部品は消す。そろわなければ前のまま', async () => {
  const site = SITE(1), w = start(site); await w.fire('install');
  Object.assign(site, SITE(2)); delete site['/_astro/b.js?v=2'];
  assert.match((await w.open('/card/')).r.body, /^v2/); w.net.on = false; assert.match((await w.open('/card/')).r.body, /^v1/); assert.equal((await w.get('/_astro/q.js')).r.body, 'q1');
  w.net.on = true; Object.assign(site, SITE(2)); for (const p of ['/card/', '/card/guide/', '/card/safety/']) await w.open(p);
  w.net.on = false; assert.match((await w.open('/card/')).r.body, /^v2/); assert.equal((await w.get('/_astro/q.js')).r.body, 'q2'); assert.ok(![...w.kept.keys()].some(k => /v=1/.test(k)));
});
test('置かないもの：パスワードの画面・受付とのやりとり・ほかのページ。やめたページは消す', async () => {
  const site = { ...SITE(1), '/card/': { status: 401, body: 'pass' } }, w = start(site); await w.fire('install'); assert.ok(!w.kept.has('/card/'));
  assert.equal((await w.open('/players/')).took, false); assert.equal((await w.get('/yosou.json')).took, false);
  assert.equal((await w.fire('fetch', { request: { method: 'GET', mode: 'cors', url: 'https://api.example/status' } })).took, false);
  assert.equal((await w.get('/_astro/a.js?v=1', { method: 'POST' })).took, false);
  delete site['/card/']; await w.open('/card/'); assert.equal(w.kept.size, 0);
});
test('英語の辞書：読んだ人のスマホにだけ置き、電波がなくても使える。入れかえのあとも残る', async () => {
  const site = { ...SITE(1), '/i18n/en.json': '{}' }, w = start(site); await w.fire('install'); assert.ok(!w.kept.has('/i18n/en.json'));
  await w.get('/i18n/en.json'); Object.assign(site, SITE(2)); await w.open('/card/'); w.net.on = false; assert.equal((await w.get('/i18n/en.json')).r.body, '{}');
});
test('パスワードを聞かれたら、係を外して開き直す（置いてある画面でごまかさない・QRの中身を行き先に書かない）', async () => {
  const site = SITE(1), w = start(site); await w.fire('install'); site['/card/'] = { status: 401, body: 'pass' };
  const { r } = await w.open('/card/#XABC'); assert.equal(r.to, O + '/card/'); assert.ok(w.asked.includes('off'));
});
