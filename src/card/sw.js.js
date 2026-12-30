// /card/sw.js を作る。中身は worker.js（ブラウザがページとは別に動かすので、まとめずにそのまま出す）
import code from './worker.js?raw';
export const GET = () => new Response(code, { headers: { 'Content-Type': 'text/javascript; charset=utf-8' } });
