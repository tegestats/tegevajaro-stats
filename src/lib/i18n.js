// 英語表示：日本語の文を「型」にして辞書で引き、英語の型に値をはめて戻す（ブラウザと検算テストで共用）
//
// 型の作り方（key）
//   ・要素の中の文字（<span class="ss">・<wbr> の切れ目はつないで1つの文にする）
//   ・子の要素（リンク・太字など）は <0> <1> … に置きかえる（英語の型で順番を入れかえられる）
//   ・選手名・クラブ名・地名などの固有名詞（names）と数字は {0} {1} … に置きかえる（値は英語にしてはめる）
//   ・空白は1つにそろえ、前後の空白は外す
// 英語の型（辞書の値）で使える書き方
//   {0}            … そのままの値（固有名詞は英語に、数字はそのまま）
//   {0|goal|goals} … 数が1なら goal、ほかは goals（例：「{0} {0|goal|goals}」→「1 goal」「3 goals」）
//   {0|ord}        … 1st・2nd・3rd・4th
//   {0|mon}        … 月の数字 → Jan〜Dec
//   <0>            … 子の要素をそのまま（中の日本語は、その要素の型で別に訳す）。型に書かなかった子の要素は消える
// 辞書の型に * を1つ入れると、くり返し出る形をまとめて訳せる（* の部分は、それだけで辞書を引いて訳す）
//   例：「「*」をXでポスト」→「Post "*" on X」、「*の数え方」→「How "*" is counted」

export const JP = /[぀-ヿ㐀-鿿！-｠]/;
const NUM = /\d+(?:,\d{3})*(?:\.\d+)?/g;
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** 固有名詞の表（{ 日本語: 英語 }）から、長い名前を先に探す正規表現を作る */
export function makeNamer(names) {
  const list = Object.keys(names)
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  const re = list.length ? new RegExp(list.map(esc).join('|'), 'g') : null;
  return { names, re };
}

/**
 * 文と子の要素の並び（parts：文字列 か null＝子の要素）から、辞書を引く型と、はめる値を作る
 * @returns {{ key: string, vals: string[] }}
 */
export function makeKey(parts, namer) {
  let el = 0;
  const vals = [];
  let key = '';
  for (const p of parts) {
    if (p === null) {
      key += `<${el++}>`;
      continue;
    }
    // 固有名詞と数字を、出てきた順に {n} にする
    const re = namer.re ? new RegExp(`${namer.re.source}|${NUM.source}`, 'g') : new RegExp(NUM.source, 'g');
    key += p
      .replace(/[{}<>]/g, c => ({ '{': '｛', '}': '｝', '<': '＜', '>': '＞' })[c])
      .replace(re, m => `{${vals.push(m) - 1}}`);
  }
  key = key.replace(/\s+/g, ' ').trim();
  return { key, vals };
}

const ORD = n => {
  const v = n % 100;
  return n + (v >= 11 && v <= 13 ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th');
};
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** 値1つを英語に（固有名詞は表から。数字はそのまま） */
export function valueEn(v, fmt, namer) {
  const n = Number(String(v).replace(/,/g, ''));
  if (fmt) {
    const [f, a, b] = fmt.split('|');
    if (f === 'ord' && !isNaN(n)) return ORD(n);
    if (f === 'mon' && n >= 1 && n <= 12) return MON[n - 1];
    if (b !== undefined) return n === 1 ? a : b;
  }
  return namer.names[v] ?? v;
}

/**
 * 英語の型に値と子の要素をはめて、並び（文字列 か 子の要素の番号）にする
 * @returns {(string|number)[]}
 */
export function render(tpl, vals, namer) {
  const out = [];
  const re = /\{(\d+)(?:\|([^}]*))?\}|<(\d+)>/g;
  let i = 0,
    m,
    buf = '';
  while ((m = re.exec(tpl))) {
    buf += tpl.slice(i, m.index);
    if (m[3] !== undefined) {
      if (buf) out.push(buf);
      buf = '';
      out.push(+m[3]);
    } else {
      const v = vals[+m[1]];
      // {0|goal|goals} は単語だけを返す（数そのものは {0} で書く）
      buf +=
        m[2] && m[2].includes('|') ? valueEn(v, '|' + m[2], namer).replace(/^\|/, '') : valueEn(v ?? '', m[2], namer);
    }
    i = re.lastIndex;
  }
  buf += tpl.slice(i);
  if (buf) out.push(buf);
  return out;
}

/** 辞書の * つきの型を、引ける形（正規表現）にしておく */
export function makePatterns(dict) {
  return Object.keys(dict)
    .filter(k => k.includes('*'))
    .map(k => {
      const [a, b] = k.split('*');
      return { re: new RegExp(`^${esc(a)}(.+)${esc(b)}$`), tpl: dict[k] };
    });
}

// 記号だけが日本語の型（「{0}・{1}」など）は、英語の記号に置きかえるだけで訳せる
const PUNCT = {
  '・': ' · ',
  '、': ', ',
  '（': ' (',
  '）': ')',
  '：': ': ',
  '／': ' / ',
  '〜': '–',
  '！': '!',
  '？': '?',
  '　': ' ',
  '＆': ' & ',
};
const punctEn = k =>
  k
    .replace(/[・、（）：／〜！？　＆]/g, c => PUNCT[c])
    .replace(/\( /g, '(')
    .replace(/ {2,}/g, ' ')
    .trim();

/** 型 → 英語の型（そのまま辞書にあるか、* つきの型にあてはまるか。固有名詞と数字だけの型はそのまま）。見つからなければ undefined */
export function lookup(key, dict, pats, depth = 0) {
  if (Object.hasOwn(dict, key)) return dict[key];
  if (!JP.test(key)) return key;
  if (!JP.test(punctEn(key))) return punctEn(key);
  if (depth > 2) return undefined;
  for (const p of pats || []) {
    const m = key.match(p.re);
    if (!m) continue;
    const inner = lookup(m[1], dict, pats, depth + 1);
    if (inner !== undefined) return p.tpl.replace('*', () => inner);
  }
  return undefined;
}

/** 子の要素のない文（属性・タイトル）を訳す。辞書にないときは null */
export function translateText(text, dict, namer, pats) {
  if (!JP.test(text)) return null;
  const { key, vals } = makeKey([text], namer);
  const tpl = lookup(key, dict, pats);
  if (tpl === undefined) return null;
  return render(tpl, vals, namer)
    .filter(x => typeof x === 'string')
    .join('');
}
