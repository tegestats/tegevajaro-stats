// 声の打ち上げ（てげ好き・トップ）に出す声。もとは掲載済みの声（src/data/suki.json）だけ。受け箱（private/）や Worker は読まない
// 長い声は「文の終わり」でだけ短くする（文の途中では切らない。次の文が「でも」などで受けているときは、意味が変わるのでそこで切らない）
import { readSuki, nickOf } from './suki.js';

export const KOE_LEN = 60; // この字数までは、続けて文を足す
export const KOE_MAX = 75; // 1つの文が長いときに、ここまでは出す
const KOE_KEEP = 90; // ブラウザに渡す数（新しい順。1回に3つ×30回ぶん）

const EMO = '[\\p{Extended_Pictographic}\\u{FE0F}\\u{200D}]*';
const END = new RegExp(
  `(?<=[。！？!?]${EMO})(?![。！？!?」』）)\\p{Extended_Pictographic}\\u{FE0F}\\u{200D}])\\s*|(?<=[笑wｗ])\\s+`,
  'u',
);
// この言葉で始まる文の前では切らない（前の文だけだと、意味が反対に伝わることがあるため）
const TURN =
  /^(でも|しかし|だけど|だけれど|けど|けれど|ただ|とはいえ|なのに|それでも|と(言|い)いたい|というのは|なんて|は(冗談|嘘|うそ))/;
const len = s => [...s].length;

/** 出す文と、続きがあるか。文の終わりで短くできない声は null（出さない） */
export function koeShort(body) {
  const flat = String(body || '')
    .replace(/(?:>>|＞＞)\d{1,5}\s*/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!flat) return null;
  if (len(flat) <= KOE_LEN) return { t: flat, more: false };
  // 文と、そのあとの空白（改行）を分けておく
  const parts = [];
  let rest = flat;
  while (rest) {
    const m = END.exec(rest);
    const cut = m ? m.index : rest.length;
    parts.push(rest.slice(0, cut));
    rest = m ? rest.slice(cut).trim() : '';
  }
  let best = '';
  for (let i = 0, t = ''; i < parts.length; i++) {
    t = flat.slice(0, flat.indexOf(parts[i], t.length) + parts[i].length);
    if (len(t) > (best ? KOE_LEN : KOE_MAX)) break;
    if (parts[i + 1] && TURN.test(parts[i + 1])) continue;
    best = t;
  }
  return best ? { t: best, more: best !== flat } : null;
}

/** 声の一覧（新しい順）：n＝レス番号、t＝文、by＝名前、m＝続きがある */
export function koeList(rows = readSuki()) {
  return [...rows]
    .reverse()
    .map(r => {
      const s = koeShort(r.body);
      return s && { n: r.no, t: s.t, by: nickOf(r), ...(s.more ? { m: 1 } : {}) };
    })
    .filter(Boolean)
    .slice(0, KOE_KEEP);
}
