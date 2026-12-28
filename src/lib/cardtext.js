// テゲサポカード：文字の点検（ブラウザ・Worker・テストで共用。QR を読む側でも同じ点検をもう一度する）
export const NAME_MAX = 12, BIO_MAX = 40, STYLE_MAX = 15, BACK_MAX = 12, MEMO_MAX = 200;

export const len = s => [...String(s)].length;
/** 見えない文字・制御文字・重ねすぎた記号を取り除き、空白をまとめる。文字としてだけ扱う（HTML にはしない） */
export const cleanText = s => (typeof s === 'string' ? s : '').slice(0, 2000)
  .normalize('NFKC')
  .replace(/[\p{Cc}\p{Cf}\p{Co}\p{Cs}\u2028\u2029\u3164\u115f\u1160]/gu, ' ')
  .replace(/\p{M}{3,}/gu, '')
  .replace(/\s+/g, ' ').trim();

const URL_RE = /(https?:|:\/\/|www\.|[a-z0-9-]+\s?\.\s?(com|net|jp|io|xyz|info|org|ly|me|tv|cc|gg|co|app|dev|site|online|shop|link|biz|tokyo)(?![a-z]))/i;
const MAIL_RE = /[a-z0-9._%+-]+\s?@\s?[a-z0-9-]+\s?\./i;
const PHONE_RE = /(?:\d[\s\-‐-―−ー~()・._/]*){9,}/;

// くらべるための形：カタカナ→ひらがな・小文字・空白と記号なし
const flat = s => String(s).normalize('NFKC').toLowerCase()
  .replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60))
  .replace(/[\s\p{P}\p{S}]/gu, '');

// 使えない言葉（人を傷つける・性的・差別）。出身・国籍・障がい・性別などを自分で名乗る言葉は入れない。ふつうの言葉に含まれにくい形だけを入れる
const NG = ['死ね', '氏ね', 'しねよ', '殺す', 'ころすぞ', 'ぶっころ', 'くたばれ', 'きちがい', '基地外', 'ちんこ', 'ちんぽ', 'まんこ', 'せっくす', 'せふれ', 'れいぷ', '強姦', '売春', '援交', 'ぱぱ活', 'おっぱい', 'えろ動画', 'ちょん公', 'ばかやろう', 'ごみくず',
  'fuck', 'shit', 'bitch', 'nigger', 'nigga', 'faggot', 'porn', 'rape', 'hitler', 'nazi', 'sinekasu', 'korosu', 'manko', 'chinko', 'chinpo', 'kichigai'].map(flat);
// 英語だけの言葉は、つづりの一部に入りやすいので（sunshine・grape など）、単語として出てきたときだけ止める
const NG_EN = new Set(NG.filter(w => /^[a-z]+$/.test(w))), NG_JA = NG.filter(w => !/^[a-z]+$/.test(w));
const FAKE = ['公式', '運営', '事務局', 'てげすた', 'tegesta', 'official', 'staff', '管理人', 'じゃーろくん', 'jleague', 'jりーぐ', '広報', '認定', '公認'].map(flat);

/** よくない言葉・連絡先が入っていたら、その説明を返す（よければ ''） */
export function badText(s) {
  if (URL_RE.test(s) || MAIL_RE.test(s)) return 'URLやメールアドレスは入れられません';
  if (PHONE_RE.test(s)) return '電話番号のような長い数字は入れられません';
  const f = flat(s);
  const words = String(s).toLowerCase().split(/[^a-z]+/);
  if (NG_JA.some(w => f.includes(w)) || words.some(w => NG_EN.has(w)) || NG_EN.has(f)) return 'その言葉は使えません。別の言葉にしてください';
  return '';
}
// admin は badminton に当たらないよう単語で見る。「公式戦」は試合のことなので止めない
const fake = v => { const f = flat(v).replaceAll('公式戦', ''); return FAKE.some(w => f.includes(w)) || String(v).toLowerCase().split(/[^a-z]+/).includes('admin'); };

/** players: [{ name, kana, romaji, no }]（cardnames.js） */
export function checkName(raw, players = []) {
  const v = cleanText(raw);
  if (!v || !/[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(v)) return { ok: false, error: '名前を入れてください' };
  if (len(v) > NAME_MAX) return { ok: false, error: `名前は${NAME_MAX}文字までです` };
  const bad = badText(v);
  if (bad) return { ok: false, error: bad };
  const f = flat(v);
  if (fake(v)) return { ok: false, error: '公式や運営とまちがえやすい名前は使えません' };
  if (players.some(p => fullNames(p).some(n => f.includes(n)))) return { ok: false, error: '選手とまちがえやすい名前は使えません' };
  return { ok: true, value: v };
}
const fullNames = p => {
  const r = String(p.romaji || '').split(/\s+/);
  return [p.name, p.kana, p.romaji, r.length > 1 ? [...r.slice(1), r[0]].join('') : ''].map(x => flat(x || '')).filter(x => x.length >= 3);
};

export function checkBio(raw) {
  const v = cleanText(raw);
  if (len(v) > BIO_MAX) return { ok: false, error: `自己紹介は${BIO_MAX}文字までです` };
  const bad = v && badText(v);
  return bad ? { ok: false, error: bad } : { ok: true, value: v };
}
/** 自分の言葉で書いた応援スタイル */
export function checkStyle(raw) {
  const v = cleanText(raw);
  if (len(v) > STYLE_MAX) return { ok: false, error: `応援スタイルは${STYLE_MAX}文字までです` };
  const bad = v && badText(v);
  return bad ? { ok: false, error: bad } : { ok: true, value: v };
}
// ---- X・Instagram のアカウント ----
// at：リンクの作り方。行き先は、この2つのサイトの、点検した名前のページだけ
const SNS = {
  x: { name: 'X', host: /^(?:x|twitter)\.com$/, re: /^\w{1,15}$/, at: v => `https://x.com/${v}` },
  ig: { name: 'Instagram', host: /^instagram\.com$/, re: /^(?!\.)(?!.*\.\.)[a-z0-9._]{1,30}(?<!\.)$/, at: v => `https://www.instagram.com/${v}/` },
};
export const SNS_KEYS = Object.keys(SNS), snsName = k => SNS[k].name;
// 人のページではない場所（ログアウトや投稿の画面など）は、名前として受け付けない
const SNS_PAGES = new Set(['home', 'i', 'intent', 'share', 'search', 'explore', 'settings', 'login', 'logout', 'signup', 'messages', 'notifications', 'compose', 'hashtag', 'account', 'accounts', 'p', 'reel', 'reels', 'stories', 'direct', 'tv', 'about', 'tos', 'privacy', 'web', 'oauth', 'download']);
/** k：x か ig。「@名前」・名前だけ・プロフィールの URL のどれでもよい。空は「入れない」。返すのは @ なしの名前 */
export function checkSns(k, raw) {
  const s = cleanText(raw), url = s.match(/^(?:https?:\/\/)?(?:www\.|mobile\.|m\.)?([a-z]+\.com)\/([^/?#]*)/i);
  if (!s) return { ok: true, value: '' };
  let v = (url ? url[2] : s).replace(/^@/, ''); if (k === 'ig') v = v.toLowerCase();
  if ((url && !SNS[k].host.test(url[1].toLowerCase())) || !SNS[k].re.test(v) || SNS_PAGES.has(v.toLowerCase())) return { ok: false, error: `${SNS[k].name}のアカウント名を確かめてください` };
  return { ok: true, value: v };
}
/** アカウントのページ。形がおかしいものは ''（リンクにしない） */
export const snsUrl = (k, id) => { const r = Object.hasOwn(SNS, k) ? checkSns(k, id) : { ok: false }; return r.ok && r.value ? SNS[k].at(r.value) : ''; };
/** 自分用メモ（相手には渡らない）。長さだけ見る */
export const cleanMemo = s => [...cleanText(s)].slice(0, MEMO_MAX).join('');

/** ひなたプレーヤーの背番号（1〜999。0 で始まるものは不可）と背ネーム（ローマ字の大文字・任意） */
export function checkHinata(noRaw, backRaw, players = []) {
  const no = String(noRaw ?? '').normalize('NFKC').trim();
  if (!/^[1-9]\d{0,2}$/.test(no)) return { ok: false, error: '背番号は1〜999の数字で入れてください（0から始まる番号は使えません）' };
  const back = cleanText(backRaw).toUpperCase();
  if (len(back) > BACK_MAX) return { ok: false, error: `背ネームは${BACK_MAX}文字までです` };
  if (back) {
    if (!/^[A-Z][A-Z .'-]*$/.test(back)) return { ok: false, error: '背ネームはローマ字の大文字で入れてください' };
    const bad = badText(back);
    if (bad) return { ok: false, error: bad };
    const f = flat(back);
    if (fake(back) || [...NG_EN].some(w => f === w)) return { ok: false, error: '公式や運営とまちがえやすい背ネームは使えません' };
    // 名字だけなら同じ名字の人もいるので止めない。フルネームと、名字＋その選手の背番号の組み合わせだけ止める
    if (players.some(p => fullNames(p).some(n => f.includes(n)) || (String(p.no) === no && f === flat(String(p.romaji || '').split(/\s+/)[0]))))
      return { ok: false, error: '選手とまちがえやすい背ネームは使えません' };
  }
  return { ok: true, value: { no: Number(no), back } };
}
