// カードの画面のボタンに付けるアイコン（線の絵。24×24）。描き方は src/config/nav.js の NAV_IC と同じ
import { s } from './view.js';
const PATHS = {
  pencil: 'M4.5 19.5l1-4.2L15.8 5a2.1 2.1 0 013 3L8.6 18.4zM13.8 7l3.1 3.1',
  cards: 'M9.5 4h8a2 2 0 012 2v10a2 2 0 01-2 2h-8a2 2 0 01-2-2V6a2 2 0 012-2zM16.5 18v.5a2 2 0 01-2 2h-8a2 2 0 01-2-2V9a2 2 0 012-2h1M13.5 13.4s-2.6-1.6-2.6-3.4a1.4 1.4 0 012.6-.7 1.4 1.4 0 012.6.7c0 1.8-2.6 3.4-2.6 3.4z',
  image: 'M6 4.5h12a2 2 0 012 2v11a2 2 0 01-2 2H6a2 2 0 01-2-2v-11a2 2 0 012-2zM4.5 17l4.8-4.6 3.4 3.2 2.6-2.4 4.2 3.8M15.2 8.9h.01',
  camera: 'M4 8.5V6a2 2 0 012-2h2.5M15.5 4H18a2 2 0 012 2v2.5M20 15.5V18a2 2 0 01-2 2h-2.5M8.5 20H6a2 2 0 01-2-2v-2.5M8.5 8.5h2.5V11H8.5zM13 8.5h2.5V11H13zM8.5 13H11v2.5H8.5zM13.5 13.5h2v2h-2z',
  gear: 'M4 7.5h8.5M17.5 7.5H20M4 16.5h2.5M11.5 16.5H20M15 5a2.5 2.5 0 110 5 2.5 2.5 0 010-5zM9 14a2.5 2.5 0 110 5 2.5 2.5 0 010-5z',
  shield: 'M12 3.5l7 2.6v5.4c0 4.4-2.9 7.6-7 9-4.1-1.4-7-4.6-7-9V6.1zM8.8 12l2.3 2.3 4.2-4.4',
};
export const icon = k => s('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }, s('path', { d: PATHS[k] }));
