// ページごとのリンクのサムネイル（ロゴ＋ページの名前）。og/p-ranking.png など
import { OG_PAGES, renderPagePng } from '../../lib/og.js';
export function getStaticPaths() {
  return Object.entries(OG_PAGES).map(([key, label]) => ({ params: { key }, props: { label } }));
}
export async function GET({ props }) {
  return new Response(await renderPagePng(props.label), { headers: { 'Content-Type': 'image/png' } });
}
