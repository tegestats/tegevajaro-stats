// テゲサポカードの日本語の文を全部集めて、英語（src/card/dict.json）にない型を出す（tests/card.test.js からも使う）
import fs from 'node:fs';
process.env.PUBLIC_TEGESTA_TEST = '1';
const { i18nData } = await import('../src/lib/i18n-data.js');
const { loadGoods } = await import('../src/card/data.js');
const { JP, makeNamer, makeKey, makePatterns, lookup } = await import('../src/lib/i18n.js');
const read = f => fs.readFileSync(f, 'utf8');
export function missing() {
  const { dict, names } = i18nData(), namer = makeNamer(names), pats = makePatterns(dict), out = new Set();
  const see = t => { if (!JP.test(t)) return; const { key } = makeKey([t], namer); if (lookup(key, dict, pats) === undefined) out.add(key); };
  for (const f of ['src/card/main.js', 'src/card/view.js', 'src/card/store.js', 'src/lib/cardcore.js', 'src/lib/cardtext.js', 'worker-card/src/index.js']) {
    const src = read(f).replace(/^\s*\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(?<=[;,{})\]\s])\/\/ .*$/gm, '').replace(/const (NG|FAKE)[A-Z_]* = [\s\S]*?;\n/g, '').replace(/\b(?:fit|notify)\([^\n]*/g, '');
    for (const m of src.matchAll(/'((?:[^'\\\n]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g)) if (m[1] !== undefined) see(m[1]); else if (!m[2].includes('${') || !/\$\{[^}]*[`'(]/.test(m[2])) see(m[2].replace(/\$\{[^}]*\}/g, '1'));
  }
  const o = JSON.parse(read('src/card/options.json')); for (const x of [...o.styles, ...o.goods]) { see(x.name); if (x.title) see(x.title); }
  for (const g of loadGoods()) { see(g.name); see(g.kind); }
  for (const b of o.bios) see(b);
  for (const m of read('src/card/safety.astro').matchAll(/'([^'\n]*[ぁ-ん][^'\n]*)'/g)) see(m[1]);
  return [...out];
}
if (import.meta.url === new URL(process.argv[1], 'file:').href) console.log(missing().join('\n'));
