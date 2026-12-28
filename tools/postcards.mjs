// ビルドのあと（npm run build の最後）に動かす：注目トピック・ランキング・スコア予想・スタメン予想のほかの「Xでポスト」も
// リンクカードにする（試合・シーズン・対戦成績・選手・てげ好き・更新履歴・直近5試合・誕生日など）。
// 1. dist の HTML から X のポストのリンク（xIntent が付けた _t＝改行つきの元の文・_a＝時点 を持つもの）を探す
// 2. 1件ずつ、白地のカード画像 dist/share/p-〇〇.jpg と受け口 dist/s/p-〇〇/ を作る（中身は postCardTree）
// 3. リンクを「見出し1行＋ハッシュタグ」と受け口の URL に置き換える（_t・_a は消える）
// 〇〇は文・時点・行き先から作る短い名前（中身が変われば名前も変わり、前のポストのカードは前の中身のまま）
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { SITE } from '../src/config/site.js';
import { flatPost } from '../src/lib/util.js';
import { renderPostCardJpg } from '../src/lib/shareimg.js';
import { sameBdayText } from '../src/lib/bday.js';

// テスト用サイト（npm run build:test）は dist-test/ に出力されるので、そちらを書きかえる
const DIST = path.resolve(process.cwd(), SITE.test ? 'dist-test' : 'dist');
// 行き先のページ → カードの左上の種類
const TAGS = {
  '': 'TOPIC',
  ranking: 'RANKING',
  players: 'PLAYERS',
  history: 'HISTORY',
  schedule: 'MATCH',
  yosou: 'YOSOU',
  tegesuki: 'TEGESUKI',
  updates: 'UPDATE',
  goals: 'MATCH',
  chants: 'CHANT',
  spots: 'SPOT',
};

const decode = s =>
  s
    .replace(/&#x([0-9a-f]+);/gi, (_, x) => String.fromCodePoint(parseInt(x, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
const escAttr = s =>
  String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const attr = (tag, name) => {
  const m = tag.match(new RegExp(`\\s${name}="([^"]*)"`));
  return m ? decode(m[1]) : '';
};
// aria-label「「〇〇」をXでポスト」「〇〇をXでポスト」から〇〇
const labelOf = a =>
  a
    .replace(/^「(.+)」を.*ポスト$/, '$1')
    .replace(/を(画像で)?Xでポスト$/, '')
    .replace(/^「|」$/g, '');

function htmlFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return p === path.join(DIST, 's') ? [] : htmlFiles(p);
    return e.name.endsWith('.html') ? [p] : [];
  });
}

/** ポストの元の文 → カードの中身（見出し・本文の行・時点とデータ元）と短いポスト文 */
// 絵文字は画像の字体にないので、カードでは消す（ポストの文にはそのまま残る）
const noEmoji = s =>
  s
    .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
export function cardOf(raw, asOf, target, label) {
  const ls = String(raw)
    .split('\n')
    .map(s => s.trim())
    .filter(Boolean);
  const tags = ls.filter(l => l.startsWith('#'));
  const credits = ls.filter(l => /^データ[：:]/.test(l));
  const body = ls.filter(l => !l.startsWith('#') && !credits.includes(l));
  const headline = noEmoji(body[0] || label);
  const rows = body.slice(1).flatMap(l =>
    l
      .split('／')
      .map(s => noEmoji(s))
      .filter(Boolean),
  );
  const key = new URL(target, SITE.url).pathname.split('/')[1] || '';
  return {
    slug: 'p-' + crypto.createHash('sha1').update(`${raw}|${asOf}|${target}`).digest('hex').slice(0, 10),
    tag: TAGS[key] || 'TEGESTA',
    label: noEmoji(label),
    headline,
    rows,
    credit: [asOf ? `${asOf}時点` : '', ...credits].filter(Boolean).join('・'),
    short: flatPost([body[0] || label, ...tags].join('\n'), ''),
    desc: flatPost(body.join('\n'), asOf),
    target,
  };
}

const landing = c => `<!doctype html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="content-security-policy" content="default-src 'none'; base-uri 'none'; form-action 'none'">
<title>${escAttr(c.headline)}｜${escAttr(SITE.name)}</title>
<meta name="robots" content="noindex"><meta name="description" content="${escAttr(c.desc)}">
<link rel="canonical" href="${escAttr(c.target)}"><meta http-equiv="refresh" content="0; url=${escAttr(c.target)}">
<meta property="og:type" content="article"><meta property="og:locale" content="ja_JP"><meta property="og:site_name" content="${escAttr(`${SITE.name} ${SITE.tagline}`)}">
<meta property="og:title" content="${escAttr(c.headline)}"><meta property="og:description" content="${escAttr(c.desc)}">
<meta property="og:url" content="${SITE.url}/s/${c.slug}/"><meta property="og:image" content="${SITE.url}/share/${c.slug}.jpg">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${escAttr(c.desc)}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${escAttr(c.headline)}"><meta name="twitter:description" content="${escAttr(c.desc)}">
<meta name="twitter:image" content="${SITE.url}/share/${c.slug}.jpg">
</head><body><p><a href="${escAttr(c.target)}">${escAttr(SITE.name)}で見る</a></p></body></html>
`;

// X のポストのリンクを1つずつ書き換える。f(tag, q) が新しい href を返す（null ならそのまま）
const eachIntent = (html, f) =>
  html.replace(/<a\b[^>]*href="https:\/\/twitter\.com\/intent\/tweet\?[^"]*"[^>]*>/g, tag => {
    const q = new URL(attr(tag, 'href')).searchParams;
    if (!q.has('_t')) return tag;
    const to = f(tag, q);
    return to ? tag.replace(/\shref="[^"]*"/, ` href="${escAttr(to)}"`) : tag;
  });
const INTENT = 'https://twitter.com/intent/tweet?';
// 普通のポスト（カードなし）：元の文と元の URL。カードを作れなかったときに戻す
const plain = q =>
  INTENT +
  new URLSearchParams({
    text: flatPost(q.get('_t'), q.get('_a') || ''),
    ...(q.get('url') ? { url: q.get('url') } : {}),
  }).toString();

async function main() {
  const files = htmlFiles(DIST);
  const cards = new Map();
  // 1. ポストを集める
  for (const f of files)
    eachIntent(fs.readFileSync(f, 'utf8'), (tag, q) => {
      const target = q.get('url') || `${SITE.url}/`;
      if (!target.startsWith(`${SITE.url}/s/`)) {
        const c = cardOf(q.get('_t'), q.get('_a') || '', target, labelOf(attr(tag, 'aria-label')));
        cards.set(c.slug, c);
      }
      return null;
    });
  // 「同じ誕生日」（ブラウザで作るポスト）：選手・マスコットの誕生日ごとに1枚（/s/b-1218/）
  const people = JSON.parse(
    (fs.readFileSync(path.join(DIST, 'index.html'), 'utf8').match(/id="bday-data"[^>]*>([^<]*)</) || [])[1] || '[]',
  );
  for (const md of new Set(people.filter(p => p.birth).map(p => p.birth.slice(5)))) {
    const c = cardOf(
      sameBdayText(
        people.filter(p => p.birth?.slice(5) === md),
        md,
        SITE.hashtags,
      ),
      '',
      `${SITE.url}/players/`,
      '同じ誕生日',
    );
    c.slug = `b-${md.replace('-', '')}`;
    cards.set(c.slug, c);
  }
  // 2. カードを作る。作れなかったカードは使わない（そのポストは普通のポストに戻す。サイトの公開は止めない）
  const failed = new Set();
  fs.mkdirSync(path.join(DIST, 'share'), { recursive: true });
  for (const c of cards.values()) {
    try {
      const jpg = await renderPostCardJpg(c);
      fs.mkdirSync(path.join(DIST, 's', c.slug), { recursive: true });
      fs.writeFileSync(path.join(DIST, 'share', `${c.slug}.jpg`), jpg);
      fs.writeFileSync(path.join(DIST, 's', c.slug, 'index.html'), landing(c));
    } catch (e) {
      failed.add(c.slug);
      console.warn(`postcards: ${c.slug}（${c.headline}）のカードを作れなかった：${e.message}`);
      // 「同じ誕生日」はブラウザが受け口の URL を使うので、受け口だけはサイトのサムネイルで作っておく
      if (c.slug.startsWith('b-')) {
        fs.mkdirSync(path.join(DIST, 's', c.slug), { recursive: true });
        fs.writeFileSync(
          path.join(DIST, 's', c.slug, 'index.html'),
          landing(c)
            .replace(`${SITE.url}/share/${c.slug}.jpg`, `${SITE.url}/og/site.png`)
            .replace(/<meta property="og:image:(width|height)"[^>]*>/g, ''),
        );
      }
    }
  }
  // 3. リンクを書き換える：カードがあれば「1行目＋ハッシュタグ」とカードの URL、なければ普通のポスト。_t・_a は必ず消す
  for (const f of files) {
    const before = fs.readFileSync(f, 'utf8');
    const html = eachIntent(before, (tag, q) => {
      const target = q.get('url') || `${SITE.url}/`;
      if (target.startsWith(`${SITE.url}/s/`)) {
        q.delete('_t');
        q.delete('_a');
        return INTENT + q.toString();
      } // すでにカード（src/lib/cards.js）
      const c = cards.get(cardOf(q.get('_t'), q.get('_a') || '', target, labelOf(attr(tag, 'aria-label'))).slug);
      return c && !failed.has(c.slug)
        ? INTENT + new URLSearchParams({ text: c.short, url: `${SITE.url}/s/${c.slug}/` }).toString()
        : plain(q);
    });
    if (html !== before) fs.writeFileSync(f, html);
  }
  console.log(
    `postcards: ${cards.size - failed.size} 枚${failed.size ? `（作れなかった ${failed.size} 件は普通のポストに戻した）` : ''}`,
  );
}

// どんなときもサイトの公開は止めない：思わぬエラーで止まったら、残った _t・_a を消して普通のポストに戻す
async function run() {
  try {
    await main();
  } catch (e) {
    console.warn(`postcards: カードを作れなかったので、すべて普通のポストに戻す：${e.stack || e.message}`);
    for (const f of htmlFiles(DIST)) {
      const before = fs.readFileSync(f, 'utf8');
      const html = eachIntent(before, (tag, q) => plain(q));
      if (html !== before) fs.writeFileSync(f, html);
    }
  }
}
if (import.meta.url === `file://${process.argv[1]}`) await run();
