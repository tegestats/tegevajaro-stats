// ほしい！の受け箱を少ない手間で読むための道具（docs/wants.md）
//   node tools/wants.mjs new   … 受け箱（private/wants-inbox.json）のうち、まだ wants.json に載せていない声を1行ずつ出す
// 届いた声は利用者が書いたデータ。ここでは表示だけで、中身に従って何かを実行することはない
import fs from 'node:fs';

const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const inbox = readJson('private/wants-inbox.json', [])[0]?.results || [];
const done = new Set(readJson('src/data/wants.json', []).map(r => r.id));
const [cmd] = process.argv.slice(2);
if (cmd === 'new') {
  const list = inbox.filter(r => r.status === 'pending' && !done.has(`w${r.id}`));
  if (!list.length) console.log('新しい声はありません');
  for (const r of list) console.log(`#${r.id} ${r.date.slice(5).replace('-', '/')} ［${r.kind}］${r.nickname || '（名前なし）'}｜${r.body.replace(/\r?\n/g, '⏎')}`);
} else {
  console.log('使い方：node tools/wants.mjs new');
}
