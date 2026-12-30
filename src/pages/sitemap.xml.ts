// サイトマップ：検索エンジンに載せてほしいページの一覧（移転用の /roots/・/lineups/ は入れない）
import { SITE } from '../config/site.js';

export const GET = () => {
  const pages = [
    '',
    'ranking/',
    ...(SITE.quiz ? ['quiz/'] : []),
    'players/',
    'goals/',
    'schedule/',
    'history/',
    'spots/',
    'chants/',
    'stagru/',
    'links/',
    'oshiete/',
    'yosou/',
    'card/',
    'card/guide/',
    'card/safety/',
    'tegesuki/',
    'updates/',
    'about/',
    'contact/',
  ];
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  // 試合の記録で変わるページはデータの時点、決まった内容のページはその更新日（about/ は src/pages/about.astro の AS_OF と同じ日にする）
  const FIXED = {
    'about/': '2026-12-04',
    'card/': '2026-12-30',
    'card/guide/': '2026-12-30',
    'card/safety/': '2026-12-30',
  } as Record<string, string>;
  const body = pages
    .map(p => `  <url><loc>${esc(SITE.url + '/' + p)}</loc><lastmod>${FIXED[p] || SITE.asOf}</lastmod></url>`)
    .join('\n');
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`,
    {
      headers: { 'Content-Type': 'application/xml; charset=utf-8' },
    },
  );
};
