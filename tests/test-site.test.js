// テスト用サイトの入口（test-site/functions/_middleware.js）：パスワードなしで見られるのは、予想の受付が読む /yosou.json だけ
import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequest } from '../test-site/functions/_middleware.js';

const env = { TEST_SITE_PASSWORD: 'test-only' };
const call = (path, { method = 'GET', auth, e = env } = {}) =>
  onRequest({
    request: new Request('https://example.test' + path, {
      method,
      headers: auth ? { Authorization: 'Basic ' + btoa(auth) } : {},
    }),
    env: e,
    next: async () => new Response('中身'),
  });

test('/yosou.json はパスワードなしで読める（検索には出さない）', async () => {
  const r = await call('/yosou.json');
  assert.equal(r.status, 200);
  assert.match(r.headers.get('X-Robots-Tag'), /noindex/);
});

test('ほかのページは、似た名前でもパスワードが要る', async () => {
  for (const p of [
    '/',
    '/yosou/',
    '/yosou.json/',
    '/yosou.json/../',
    '/a/yosou.json',
    '/?x=/yosou.json',
    '/koe.json',
    '/%79osou.json',
  ])
    assert.equal((await call(p)).status, 401, p);
  assert.equal((await call('/yosou.json', { method: 'POST' })).status, 401);
});

test('正しい ID とパスワードなら見られ、まちがいなら見られない', async () => {
  assert.equal((await call('/', { auth: 'tegesta:test-only' })).status, 200);
  assert.equal((await call('/', { auth: 'tegesta:wrong' })).status, 401);
  assert.equal((await call('/yosou.json', { e: {} })).status, 503);
});
