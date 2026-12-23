// ページに直接書くプログラムが、文節の改行（integrations/phrase-break.mjs）をじゃましないこと
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HEARTS_EARLY, MATCHDAY_EARLY, PNO_EARLY, SWEEP_EARLY, YOSOU_EARLY } from '../src/config/inline.js';
import { addPhraseBreaks } from '../integrations/phrase-break.mjs';

test('プログラムの中の「<」をタグと読みまちがえず、そのあとの文にも改行の切れ目が入る', () => {
  for (const s of [HEARTS_EARLY, MATCHDAY_EARLY, PNO_EARLY, SWEEP_EARLY, YOSOU_EARLY]) {
    const out = addPhraseBreaks(`<section><script>${s}</script><p>次の試合もスタジアムで応援しよう</p></section>`);
    assert.ok(out.includes(s), 'プログラムの中身は変えない');
    assert.match(out, /<p>.*<wbr>.*<\/p>/);
  }
});
