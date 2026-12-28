// リンクカードの画像（/share/t-〇〇.jpg・/share/r-〇〇.jpg・/share/y-21-2-1.jpg。1200×630）。中身は src/lib/cards.js、絵は src/lib/shareimg.js の cardTree
import fs from 'node:fs';
import path from 'node:path';
import { cardItems, cardSlug } from '../../lib/cards.js';
import { renderCardJpg } from '../../lib/shareimg.js';
export function getStaticPaths() {
  return cardItems().map(item => ({ params: { slug: cardSlug(item) }, props: { item } }));
}
// 作れなかったときはサイトのアイコンを返す（サイトの公開は止めない）
export async function GET({ props }) {
  try {
    return new Response(await renderCardJpg(props.item), { headers: { 'Content-Type': 'image/jpeg' } });
  } catch (e) {
    console.warn(`share/${props.item.kind}-${props.item.id}.jpg を作れなかった：${e.message}`);
    return new Response(fs.readFileSync(path.resolve(process.cwd(), 'public/apple-touch-icon.png')), {
      headers: { 'Content-Type': 'image/png' },
    });
  }
}
