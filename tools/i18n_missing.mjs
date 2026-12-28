// 英語表示の辞書にない文を、ビルドしたページ（dist）から探して一覧にする（npm run i18n:check）
// ブラウザの src/scripts/i18n.js と同じ切り方（要素ごと・子の要素は <n>・固有名詞と数字は {n}）で型を作り、辞書を引く。
// 見つかった型に英語を付けて src/i18n/dict-pages.json に足す（docs/i18n.md）。
// ※ ブラウザで JS があとから作る文（予想・スタメン予想・誕生日のお祝いなど）は、ここでは見えない。
//   そういう文は英語表示で開いて、開発者ツールのコンソールで [...__i18nMissing] を見る
import fs from 'node:fs';
import path from 'node:path';
import { i18nData } from '../src/lib/i18n-data.js';
import { JP, makeNamer, makeKey, makePatterns, lookup } from '../src/lib/i18n.js';

const DIST = process.argv[2] || 'dist';
const { dict, names } = i18nData();
const namer = makeNamer(names);
const pats = makePatterns(dict);

const VOID = /^(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/i;
const RAW = /^(script|style)$/i;
const dec = s =>
  s.replace(
    /&(amp|lt|gt|quot|#39|#x27|nbsp);/g,
    (m, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", '#x27': "'", nbsp: '\u00a0' })[e],
  );
const attrsOf = s =>
  Object.fromEntries([...s.matchAll(/([\w:-]+)(?:="([^"]*)")?/g)].map(m => [m[1].toLowerCase(), dec(m[2] ?? '')]));

// とても小さな HTML の読み取り（Astro が書き出した形だけを相手にする）
function parse(html) {
  const root = { tag: '#root', attrs: {}, kids: [] };
  const stack = [root];
  const re = /<(\/?)([a-zA-Z][\w-]*)([^>]*)>|<!--[\s\S]*?-->|<!doctype[^>]*>/gi;
  let i = 0,
    m;
  while ((m = re.exec(html))) {
    const top = stack[stack.length - 1];
    if (m.index > i) top.kids.push(dec(html.slice(i, m.index)));
    i = re.lastIndex;
    if (!m[2]) continue;
    const tag = m[2].toLowerCase();
    if (m[1]) {
      for (let k = stack.length - 1; k > 0; k--)
        if (stack[k].tag === tag) {
          stack.length = k;
          break;
        }
      continue;
    }
    const el = { tag, attrs: attrsOf(m[3]), kids: [] };
    top.kids.push(el);
    if (RAW.test(tag)) {
      const end = html.indexOf(`</${tag}`, i);
      i = end < 0 ? html.length : end;
      re.lastIndex = i;
      continue;
    }
    if (!VOID.test(tag) && !m[3].endsWith('/')) stack.push(el);
  }
  return root;
}

const cls = el => ` ${el.attrs.class || ''} `;
const isBox = el => el.tag === 'span' && (cls(el).includes(' ss ') || cls(el).includes(' nw '));
const skipText = el => /^(script|style|textarea|svg|code|pre|template)$/.test(el.tag) || 'data-noi18n' in el.attrs;
const skipAttr = el => /^(script|style|svg|template)$/.test(el.tag) || 'data-noi18n' in el.attrs;
const ATTRS = ['placeholder', 'aria-label', 'title', 'alt', 'data-label'];

const missing = new Map();
const check = (key, where) => {
  if (JP.test(key) && lookup(key, dict, pats) === undefined && !missing.has(key)) missing.set(key, where);
};

function walk(el, where, noText, noAttr) {
  noText = noText || skipText(el);
  noAttr = noAttr || skipAttr(el);
  if (!noAttr)
    for (const a of ATTRS) if (el.attrs[a] && JP.test(el.attrs[a])) check(makeKey([el.attrs[a]], namer).key, where);
  if (!noText && el.tag !== '#root' && !isBox(el)) {
    const parts = [];
    const flat = n => {
      for (const c of n.kids) {
        if (typeof c === 'string') {
          if (typeof parts.at(-1) === 'string') parts[parts.length - 1] += c;
          else parts.push(c);
        } else if (c.tag === 'wbr') continue;
        else if (isBox(c)) flat(c);
        else parts.push(null);
      }
    };
    flat(el);
    if (parts.some(p => typeof p === 'string' && JP.test(p))) check(makeKey(parts, namer).key, where);
  }
  for (const c of el.kids) if (typeof c !== 'string') walk(c, where, noText, noAttr);
}

const pages = fs
  .readdirSync(DIST, { recursive: true })
  .map(String)
  .filter(f => f.endsWith('index.html') && !/^(s|share|og)[\\/]/.test(f));
for (const f of pages) {
  const html = fs.readFileSync(path.join(DIST, f), 'utf8');
  const where = '/' + path.dirname(f).replace(/\\/g, '/').replace(/^\.$/, '');
  const doc = parse(html);
  const title = html.match(/<title>([^<]*)<\/title>/);
  if (title) check(makeKey([dec(title[1])], namer).key, where);
  const body = (function find(n) {
    if (n.tag === 'body') return n;
    for (const c of n.kids)
      if (typeof c !== 'string') {
        const r = find(c);
        if (r) return r;
      }
    return null;
  })(doc);
  if (body) walk(body, where, false, false);
}

if (!missing.size) {
  console.log('英語の辞書にない文はありません');
  process.exit(0);
}
console.log(`英語の辞書にない文が ${missing.size} 件あります（src/i18n/dict-pages.json に足してください）`);
for (const [k, w] of missing) console.log(`${w}\t${k}`);
process.exitCode = 1;
