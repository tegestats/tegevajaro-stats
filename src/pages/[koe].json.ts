// /koe.json：声の打ち上げ（src/components/Koe.astro）に出す声。掲載済みの声だけ（src/lib/koe.js）。画面に近づいたときだけ読む
// いまはテスト用サイトだけで作る。本番に出すときは src/pages/koe.json.ts に移して getStaticPaths を消す
import { koeList } from '../lib/koe.js';
import { SITE } from '../config/site.js';
import { loadDefaultJapaneseParser } from 'budoux';
// 文節の切れ目に見えない印（U+200B）を入れて渡す（言葉の途中で改行しないように。ブラウザで <wbr> にする）
const parser = loadDefaultJapaneseParser();
export const getStaticPaths = () => (SITE.test ? [{ params: { koe: 'koe' } }] : []);
export const GET = () => new Response(JSON.stringify(koeList().map(k => ({ ...k, t: parser.parse(k.t).join('\u200B') }))), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
