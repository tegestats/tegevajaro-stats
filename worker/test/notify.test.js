// 届いたことの通知（Discord）：秘密の値があるときだけ・人を呼ばない・長さを切る
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { notify } from '../src/index.js';

test('DISCORD_WEBHOOK がなければ何もしない（テスト用の Worker）', () => {
  let called = false;
  notify(
    {},
    {
      waitUntil: () => {
        called = true;
      },
    },
    'x',
  );
  assert.equal(called, false);
});

test('DISCORD_WEBHOOK があれば、返事のあとに送る', async () => {
  const sent = [];
  const orig = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    sent.push({ url, body: JSON.parse(init.body) });
    return new Response(null, { status: 204 });
  };
  try {
    const waits = [];
    notify({ DISCORD_WEBHOOK: 'https://discord.example/hook' }, { waitUntil: p => waits.push(p) }, '💗 てげ好き', [
      '',
      '@everyone ' + 'あ'.repeat(3000),
    ]);
    await Promise.all(waits);
  } finally {
    globalThis.fetch = orig;
  }
  assert.equal(sent.length, 1);
  assert.equal(sent[0].url, 'https://discord.example/hook');
  assert.deepEqual(sent[0].body.allowed_mentions, { parse: [] });
  assert.ok(sent[0].body.content.startsWith('**💗 てげ好き**\n@everyone'));
  assert.ok(sent[0].body.content.length <= 1900);
});
