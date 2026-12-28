// 英語表示の辞書（英語を選んだ端末だけが読む。src/scripts/i18n.js）
import { i18nData } from '../../lib/i18n-data.js';

export const GET = () =>
  new Response(JSON.stringify(i18nData()), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
