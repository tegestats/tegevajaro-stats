// リンクカードの画像（/share/t-〇〇.jpg・/share/r-〇〇.jpg・/share/y-21-2-1.jpg。1200×630）。中身は src/lib/cards.js、絵は src/lib/shareimg.js の cardTree
import { cardItems, cardSlug } from '../../lib/cards.js';
import { renderCardJpg } from '../../lib/shareimg.js';
export function getStaticPaths() {
  return cardItems().map(item => ({ params: { slug: cardSlug(item) }, props: { item } }));
}
export async function GET({ props }) {
  return new Response(await renderCardJpg(props.item), { headers: { 'Content-Type': 'image/jpeg' } });
}
