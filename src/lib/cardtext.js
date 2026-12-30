// テゲサポカード：文字の点検（ブラウザ・Worker・テストで共用。QR を読む側でも同じ点検をもう一度する）
export const NAME_MAX = 12, BIO_MAX = 40, STYLE_MAX = 15, MEMO_MAX = 200, WEB_MAX = 120;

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
  return badWord(s) ? 'その言葉は使えません。別の言葉にしてください' : '';
}
function badWord(s) {
  const f = flat(s);
  return NG_JA.some(w => f.includes(w)) || NG_EN.has(f) || String(s).toLowerCase().split(/[^a-z]+/).some(w => NG_EN.has(w));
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

// ---- Webサイト（1つだけ） ----
// 行き先がわからない短縮URL・広告の URL と、知らない人と直接つながる連絡先（LINE など）は受け付けない
const WEB_SHORT = ['bit.ly', 't.co', 'tinyurl.com', 'goo.gl', 'is.gd', 'v.gd', 'ow.ly', 'x.gd', 'buff.ly', 'cutt.ly', 'rebrand.ly', 'shorturl.at', 'lnkd.in', 'rb.gy', 'onl.tl', 'onl.sc', 'onl.la', 'ux.nu', 'qr.paps.jp', 'amzn.to', 'amzn.asia', 'a.r10.to', 'r10.to', 'px.a8.net', 'hb.afl.rakuten.co.jp', 'ck.jp.ap.valuecommerce.com'];
const WEB_TALK = ['line.me', 'lin.ee', 'discord.gg', 'discord.com', 't.me', 'telegram.me', 'wa.me', 'whatsapp.com', 'kakao.com', 'signal.me', 'signal.group', 'm.me'];
const WEB_FILE = /\.(?:apk|exe|msi|dmg|pkg|zip|rar|7z|iso|bat|scr|jar|ipa|mobileconfig)$/i;
const onHost = (h, list) => list.some(x => h === x || h.endsWith(`.${x}`));
/** URL の「だれが見ても同じ形」。https だけ・ふつうの英数字のドメインだけ。追跡用の印と # から後ろは取り除く。空は「入れない」 */
export function checkWeb(raw) {
  const no = error => ({ ok: false, error }), s = (typeof raw === 'string' ? raw : '').slice(0, 2000).trim();
  if (!s) return { ok: true, value: '' };
  const bad = 'WebサイトのURLを確かめてください'; let u;
  if (/[\s\\\p{Cc}\p{Cf}]/u.test(s) || (/^[a-z][a-z0-9+.-]*:/i.test(s) && !/^https?:\/\//i.test(s))) return no(bad);
  try { u = new URL(/^https?:\/\//i.test(s) ? s.replace(/^http:/i, 'https:') : `https://${s}`); } catch { return no(bad); }
  const h = u.hostname;
  if (u.protocol !== 'https:' || u.username || u.password || u.port || !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,24}$/.test(h) || h.includes('xn--') || /\.(?:local|localhost|internal|test|invalid|example|onion)$/.test(h)) return no(bad);
  if (onHost(h, WEB_SHORT)) return no('短くしたURLは使えません。開いた先のURLを入れてください');
  if (onHost(h, WEB_TALK)) return no('LINEなどの連絡先は入れられません');
  if (WEB_FILE.test(u.pathname)) return no(bad);
  if ((h.includes('tegestats') && !onHost(h, ['tegestats.com'])) || (h.includes('tegevajaro') && !onHost(h, ['tegevajaro.com']))) return no('公式や運営とまちがえやすいURLは使えません');
  u.hash = '';
  const cut = [...u.searchParams.keys()].filter(k => /^(?:utm_.*|fbclid|gclid|yclid|igsh|igshid|si|feature)$/.test(k)); if (cut.length) for (const k of cut) u.searchParams.delete(k);
  let words = u.href; try { words = decodeURIComponent(words); } catch { /* 読めない形のときは、そのまま見る */ }
  if (badWord(words)) return no('その言葉は使えません。別の言葉にしてください');
  if (u.href.length > WEB_MAX) return no('URLが長すぎます。トップページなど、短いURLにしてください');
  return { ok: true, value: u.href };
}
/** リンクにしてよい URL。いまの決まりに合わないものは ''（リンクにしない） */
export const webUrl = v => { const r = checkWeb(v); return r.ok ? r.value : ''; };
/** 画面に出すサイトの名前（ドメイン） */
export const webHost = v => { try { return new URL(v).hostname.replace(/^www\./, ''); } catch { return ''; } };
/** コピーした文字 → どの欄の何か。{ ok, k: 'x' | 'ig' | 'web', value }。アプリの「共有」は、リンクの前に文が付くことがあるので、文の中のリンクを探す */
export function sortLink(raw) {
  const s = (typeof raw === 'string' ? raw : '').slice(0, 2000).trim(), url = s.match(/https?:\/\/[\p{L}\p{N}\-._~:/?#@!$&*+,;=%]+/iu)?.[0] || (/^[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/\S*)?$/i.test(s) ? s : '');
  if (!url) return { ok: false, error: 'リンクが見つかりませんでした。プロフィールのリンクをコピーしてから、もう一度押してください' };
  const h = url.replace(/^https?:\/\//i, '').split(/[/?#]/)[0].toLowerCase().replace(/^(?:www|mobile|m)\./, ''), k = SNS_KEYS.find(n => SNS[n].host.test(h)) || 'web';
  const r = k === 'web' ? checkWeb(url) : checkSns(k, url);
  if (r.ok && !r.value) return { ok: false, error: `${SNS[k].name}のアカウント名を確かめてください` };
  return r.ok ? { ok: true, k, value: r.value } : r;
}
/** 自分用メモ（相手には渡らない）。長さだけ見る */
export const cleanMemo = s => [...cleanText(s)].slice(0, MEMO_MAX).join('');
