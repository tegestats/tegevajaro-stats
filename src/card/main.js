// テゲサポカードの画面（/card/）。計算は src/lib/cardcore.js、保存と顔認証は store.js、カードの絵は view.js
import qrcode from 'qrcode-generator';
import { SHOW, normalizeCard, publicView, sameOshi, encodeQr, decodeQr, qrAlive, makeFriend, dateOf, FRIEND_MAX } from '../lib/cardcore.js';
import { checkName, checkBio, checkStyle, checkSns, snsUrl, snsName, SNS_KEYS, checkWeb, webUrl, webHost, sortLink, STYLE_MAX, BIO_MAX } from '../lib/cardtext.js';
import { norm, indexCard, findCards, choices, filterCount, oshiLevel, OSHI_LINES, NO_FILTER, OTHERS } from '../lib/cardfind.js';
import { PLAYERS } from '../lib/cardnames.js';
import { mountTs, whenTs } from '../scripts/ts.js';
import { stage } from './stage.js';
import { touch } from '../scripts/postimage.js';
import { makeQr, fitQr } from './qr.js';
import { watchQr, cardQr } from './camera.js';
import { stayOn, letSleep } from './awake.js';
import { keepPage } from './offline.js';
import { signPad } from './signpad.js';
import { h, s, GLINT, cardEl, giftEl, fitCard, shirt, cardImage } from './view.js';
import { GLOW_LINES, glowOf, toNext, foilOf, putGlow } from './glow.js';
import { icon } from './icons.js';
import { stepMake, stepSwap, stepKeep } from './guideart.js';
import { DEMO, hasDemo, putDemo, dropDemo } from './demo.js';
import { alive, calm, turnOut, turnIn } from './shine.js';
import { S, change, watch, ready, friendOf, setApi, api, setCard, setFriend, setMemo, dropFriend, undoFriend, sync, refresh, inApp, canPasskey, register, addKey, login, useMove, gotMove, wipeAll, handoff, readHandoff, useHandoff, unsaved, pending, isMine, isStopped, closeHere, closeOthers } from './store.js';

const root = document.getElementById('cardApp'), D = JSON.parse(document.getElementById('card-data').textContent), O = D.options;
setApi(root.dataset.api);
// ボット対策：人の操作（チェック）が要るときは tsAsk が立つ。保存を待っているあいだだけ、画面のまん中に出す（ふだんはページの下にあって気づけないため）
const tsForm = document.getElementById('cardTs'); let tsAsk = false;
const ts = mountTs(tsForm, 'card', { 'before-interactive-callback': () => { tsAsk = true; }, 'after-interactive-callback': () => { tsAsk = false; } });
/** 保存しそうになったら、先に確認をすませておく（押してから待つと、iPhone は顔認証を出してくれないことがある） */
const warm = () => { if (!off && navigator.onLine) { whenTs(); ts.render().catch(() => {}); } };
const byDay = new Map(D.matches.map(m => [m.day, m])), byId = new Map([...D.players, ...OTHERS].map(p => [p.id, p]));
const styleName = v => (typeof v === 'string' ? v : O.styles.find(x => x.id === v)?.name || '');   // 一覧の番号か、自分の言葉
const jpDate = day => { const [y, m, d] = dateOf(day).split('-').map(Number); return `${y}/${m}/${d}`; };
const played = m => m.gf !== null;
const PAGE = location.origin + location.pathname;
let off = false, view = 'home', arg = null, note = '';

// ---- 部品 ----
const btn = (label, fn, cls = 'cd-sub', props = {}) => h('button', { type: 'button', class: 'cd-btn ' + cls, on: { click: fn }, ...props }, label);
const main = (label, fn, props) => btn(label, fn, 'cd-main', props);
/** 入力欄の右端に「×」を付ける。1回押すと中身が消え、そのまま書き直せる（execCommand で消すと、端末の「取り消す」で元に戻せる）。空のあいだは出さない（CSS の :placeholder-shown で見分けるので、placeholder をかならず持たせる） */
const clearable = i => {
  if (!i.placeholder) i.placeholder = ' ';
  return h('div', { class: 'cd-clr' }, i, h('button', { type: 'button', class: 'cd-x', 'aria-label': '入力した文字を消す', on: { click: () => { i.focus(); i.select(); if (!document.execCommand('delete') || i.value) { i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); } } } },
    s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, s('path', { d: 'M7 7l10 10M17 7L7 17' }))));
};
const link = (label, href) => h('a', { class: 'cd-link', href }, label);
/** 絵の文字列（guideart.js。自分で書いた決まった絵だけ）を、画面に置ける形にする */
const art = html => { const t = document.createElement('template'); t.innerHTML = html; return h('span', { class: 'cd-step-a' }, t.content); };
/** はじめての人に出す、3つのステップ。at：いまどこか（1＝作る、2＝交換する）。1回でも交換したら出さない */
const steps = at => h('nav', { class: 'cd-steps', 'aria-label': '遊び方' }, h('ol', {}, [[stepMake, 'make', '作る', '名前と推しだけ'], [stepSwap, 'swap', '交換する', '会った人とQRで'], [stepKeep, 'collect', '集める', 'カード帳に並ぶ']].map(([a, id, t, say], i) =>
  h('li', { class: i + 1 === at ? 'on' : '', 'aria-current': i + 1 === at && 'step' }, h('a', { href: `${root.dataset.guide}#${id}` }, art(a()), h('span', { class: 'cd-step-t' }, h('b', { 'data-noi18n': '' }, String(i + 1)), h('span', {}, t)), h('span', { class: 'cd-step-s' }, say))))),
  h('p', { class: 'cd-links' }, link('絵で見る遊び方', root.dataset.guide)));
const safety = () => link('安心して使うために', root.dataset.safety);
const panel = (title, ...kids) => h('section', { class: 'card cd-panel' }, title && h('h2', { class: 'links-h' }, title), ...kids);
/** 用が1つだけの画面：文とボタンを中央に、ボタンは横いっぱいに */
const solo = (title, ...kids) => { const e = panel(title, ...kids); e.classList.add('cd-center'); return e; };
// 画面の行き来：開いた順に stack に積む。画面の「もどる」も、スマホやブラウザの「戻る」も、1つ前の画面へ
const ONCE = new Set(['scan', 'next', 'take', 'move', 'moved', 'guest', 'qr']);   // 用が済んだら戻らない画面（次の画面と入れかえる）
let stack = ['home'], skip = false;
// カードの表と裏の行き来では、カードだけを入れかえる（まわりは描き直さず、画面も動かさない）。ほかの画面へは、その先頭へ
const FACES = new Set(['home', 'qr']);
history.scrollRestoration = 'manual';   // 「戻る」でブラウザが画面を動かさないように
const open = v => {
  const flat = FACES.has(view) && FACES.has(v) && flip.isConnected && S.card && !S.stopped && !S.scan && !off;
  view = v;
  if (flat) { if (v !== 'qr') letSleep('qr'); sideEl(); return; }
  if (v !== 'qr') { letSleep('qr'); clearTimeout(qrTimer); hideQr = null; if (v !== 'home') backSide = null; }
  note = ''; render(); root.scrollIntoView({ block: 'start' });
};
const base = () => { stack = [view]; history.replaceState({ cd: 0, v: view }, ''); };
const go = (v, a = null) => {
  const i = stack.lastIndexOf(v), top = stack.at(-1); arg = a;
  if (i >= 0) { const n = stack.length - 1 - i; stack.length = i + 1; if (n) { skip = true; setTimeout(() => { skip = false; }, 600); history.go(-n); } }
  else if (ONCE.has(top) || (top === 'show' && v === 'qr')) { stack[stack.length - 1] = v; history.replaceState({ cd: stack.length - 1, v }, ''); }
  else { stack.push(v); history.pushState({ cd: stack.length - 1, v }, ''); }
  open(v);
};
addEventListener('popstate', e => {
  if (skip) { skip = false; return; }
  const d = e.state?.cd; if (d === undefined) return;
  const dlg = [...document.querySelectorAll('.cd-dlg[open], .cd-stage[open]')];
  if (dlg.length) { dlg.forEach(x => x.close()); history.pushState({ cd: stack.length - 1, v: view }, ''); return; }   // 小さな窓が開いているときは、窓だけ閉じる
  if (view === 'scan' && S.scan) { dec = NONE; change(x => { x.scan = null; }); }   // 届いたカードの画面でスマホの「戻る」：「もどる」と同じ
  if (d === stack.length) stack.push(e.state.v); else stack.length = Math.min(d + 1, stack.length);
  arg = null; open(stack.at(-1));
});
/** 「もどる」：どの画面でも、親指の届く左下のここだけ（画面のいちばん最後に入れる）。下に別の「おわる」「やめる」は置かない */
const back = (fn = () => go(stack.at(-2) || 'home')) => btn('もどる', fn, 'cd-bk');
const bar = () => h('div', { class: 'cd-back' }, back());
/** ボタンが2つのとき：左に白（もどる・いいえ）、右にピンク。縦には積まない */
const duo = (left, right) => h('div', { class: 'cd-duo' }, left, right);
// 開いたときは見出しに合わせる（入力欄に合うと、スマホでキーボードが出て見づらい）
/** 窓の下（foot）は「もどる」。ピンクのボタンがあるときは、中身を作る側で foot.append して右に並べる。foot: false … 直す窓。中の「保存する」で閉じる */
function dialog(title, build, { foot: has = true } = {}) {
  const d = h('dialog', { class: 'cd-dlg', 'aria-label': title }), close = () => d.close(), foot = h('div', { class: 'cd-duo cd-dlg-f' }, back(close));
  d.append(h('div', { class: 'cd-dlg-h' }, h('h2', { class: 'links-h', tabindex: '-1', autofocus: true }, title)), ...[build(close, foot)].flat().filter(Boolean));
  if (has) d.append(foot);
  d.addEventListener('close', () => { d.remove(); render(); });
  d.addEventListener('click', e => { if (e.target === d) close(); });
  document.body.append(d); d.showModal(); return d;
}
/** 直す画面の終わり：ピンクの「保存する」を幅いっぱいに。どの直す画面でも同じ */
const saveRow = (fn, ...more) => h('div', { class: 'cd-row cd-save' }, main('保存する', fn), ...more);
/** はい・いいえを聞く。答えずに閉じたら null */
const ask = (title, text, yes, no) => new Promise(ok => {
  let v = null;
  const d = dialog(title, (close, foot) => { foot.replaceChildren(btn(no, () => { v = false; close(); }, 'cd-bk'), main(yes, () => { v = true; close(); })); return h('p', { class: 'cd-p' }, text); });
  d.addEventListener('close', () => ok(v));
});
const busy = async (b, msg, fn) => { b.disabled = true; msg.textContent = ''; try { await fn(); } catch (e) { msg.textContent = e.message; } finally { b.disabled = false; } };
const msgEl = () => h('p', { class: 'cd-msg', role: 'status' });

/** カードの中身 → 見た目の材料。link：X・Instagram・Webサイトを押せるようにする（true：登録した相手のカード。Webサイトは確かめてから開く／'own'：自分のカード。そのまま開くので、正しく入れたか確かめられる） */
function model(v, { sample = false, link = false } = {}) {
  const p = v.oshi?.id ? byId.get(v.oshi.id) : null;
  return { name: v.name, sample,
    oshi: !v.oshi ? null : v.oshi.id ? { no: p?.no ?? v.oshi.no, pos: p?.pos || '', name: p?.name || `背番号${v.oshi.no}`, mark: p?.mark } : { no: 0, pos: '', name: '箱推し' },
    style: styleName(v.style), own: typeof v.style === 'string', bio: v.bio || '', sign: v.sign || '',
    acc: [...SNS_KEYS.filter(k => v.acc?.[k]).map(k => ({ k, id: v.acc[k], href: link ? snsUrl(k, v.acc[k]) : '' })),
      ...(v.acc?.web ? [{ k: 'web', id: webHost(v.acc.web), href: link === 'own' ? webUrl(v.acc.web) || '' : '', open: link === true && webUrl(v.acc.web) ? () => webDialog(webUrl(v.acc.web)) : null }] : [])] };
}
/** 相手が書いたWebサイトは、行き先を見せて、確かめてから開く */
const webDialog = url => dialog('このサイトを開きますか？', (close, foot) => {
  foot.append(h('a', { class: 'cd-btn cd-main', href: url, target: '_blank', rel: 'noopener noreferrer nofollow', on: { click: () => setTimeout(close) } }, 'サイトを開く'));
  return [h('p', { class: 'cd-web-h', 'data-noi18n': '' }, webHost(url)), h('p', { class: 'cd-hint cd-web-u', 'data-noi18n': '' }, url),
  h('p', { class: 'cd-p' }, '相手が自分で入れたサイトです。テゲスタ！では中身を確かめていません。パスワードやお金のことを聞かれたら、すぐに閉じてください。')];
});
// カードの光は、交換した人数で変わる（自分のカードの表と裏・ポスト用の画像だけ。相手には渡さない。人数そのものは出さない）
let trial = null;   // 光を試しているときの人数（テスト用サイトの設定から。記録には残さず、開き直すと戻る）
const swaps = () => trial ?? S.order.length;
const glow = () => glowOf(swaps());
const accOff = () => !!S.card.acc && S.card.show.acc === false;
// 自分のカードには、SNS・Webサイトを入れたらすぐアイコンを出す。相手に見せない設定のあいだは、うすくする（相手に渡る中身は publicView のまま）
const myModel = () => ({ ...model(publicView(S.card)), acc: model({ acc: S.card.acc }, { link: 'own' }).acc.map(a => ({ ...a, off: accOff() })), glow: glow() });
const ownEl = (o = {}) => cardEl(model(publicView(S.card)), o);
const liveEl = (m, o = {}) => alive(cardEl(m), { enter: o.enter });
// 自分のカードは、表（カード）と裏（交換用のQR）の1枚。画面を作り直しても同じ入れ物を使い続ける（動きが途中で切れないように）
const flip = h('div', { class: 'cd-flip' });
let homeCard = null, homeKey = '', backSide = null;
const frontCard = () => {
  const m = myModel(), k = JSON.stringify([m, S.stopped]);
  if (k !== homeKey || !homeCard) { homeCard = alive(cardEl(m), { enter: true, tap: S.stopped ? null : () => startExchange() }); if (!S.stopped) homeCard.querySelector('.cdc-c').append(h('button', { type: 'button', class: 'cdc-tap cdc-pill' }, icon('qr'), h('span', {}, 'タップして自分のQRを見せる'))); homeKey = k; }
  return homeCard;
};
// 見えていない面も重ねて置いておき、表と裏をいつも同じ大きさにする（高いほうにそろう）
const face = (on, under) => { on.classList.remove('cd-under'); under?.classList.add('cd-under'); flip.replaceChildren(...[on, under].filter(Boolean)); };
const homeEl = () => {
  const card = frontCard(), from = backSide; backSide = null;
  if (flip.firstChild !== card) face(card, S.stopped ? null : backEl(() => {}).el);
  if (from) turnIn(flip, card);
  return flip;
};
const dayLine = day => matchLine(day) || h('span', {}, jpDate(day));
const matchLine = (day, { score = true } = {}) => {
  const m = byDay.get(day); if (!m) return null;
  // 負けた試合はスコアを出さない
  const sc = score && played(m) && m.gf >= m.ga ? ` ${m.gf}-${m.ga}` : '';
  return h('span', {}, `${jpDate(day)} ${m.opp}戦（${m.ha === 'H' ? 'ホーム' : 'アウェイ'}）${sc}`);
};

// ---- カード作り（名前と推しだけ） ----
const SAMPLE = 'テゲ太郎';
/** 推しの一覧（1つ選ぶ）。null＝まだ決めていない、id 0＝箱推し、1・2＝ジャーロくんと監督（OTHERS）。退団した選手は、いま選んであるときだけ出す */
function oshiList(now, onPick) {
  const pick = (o, label) => h('button', { type: 'button', class: 'cd-num', 'aria-label': o?.no ? `${o.no} ${label}` : label, 'aria-pressed': String((now?.id ?? null) === (o?.id ?? null)), on: { click: e => {
    box.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget))); onPick(o && { id: o.id, no: o.no });
  } } }, shirt(o || { no: null }), h('span', {}, label));
  const box = h('div', { class: 'cd-nums', role: 'group', 'aria-label': '推し' }, pick(null, 'まだ決めていない'), pick({ id: 0, no: 0 }, '箱推し'), OTHERS.map(p => pick(p, p.name)), D.players.filter(p => !p.off || p.id === now?.id).map(p => pick(p, p.name)));
  return box;
}
/** はじめてのカード作り。あとから直すのは「プロフィールを直す」の「名前」「推し」（editor） */
function maker(mode) {
  const src = S.draft, d = { ...src, name: src.name, oshi: src.oshi };
  const view0 = () => ({ ...publicView({ ...d }), name: checkName(d.name, PLAYERS).ok ? checkName(d.name, PLAYERS).value : SAMPLE });
  let card = cardEl({ ...model(view0(), { sample: !d.name }), glow: 0 });
  const msg = msgEl(), count = h('span', { class: 'cd-count', 'data-noi18n': '' });
  const paint = () => { const n = cardEl({ ...model(view0(), { sample: !checkName(d.name, PLAYERS).ok }), glow: 0 }); card.replaceWith(n); card = n; count.textContent = `${[...d.name.trim()].length}/12`; change(x => { x.draft = { ...x.draft, name: d.name, oshi: d.oshi }; }); };
  const input = h('input', { type: 'text', id: 'cdName', autocomplete: 'off', enterkeyhint: 'done', placeholder: SAMPLE, value: d.name, 'aria-describedby': 'cdNameHint',
    on: { input: () => { warm(); d.name = input.value; const r = checkName(d.name, PLAYERS); msg.textContent = d.name.trim() && !r.ok ? r.error : ''; paint(); } } });
  const nums = oshiList(d.oshi, o => { d.oshi = o; paint(); });
  requestAnimationFrame(() => { const b = nums.querySelector('[aria-pressed="true"]'); if (b) nums.scrollTop = b.offsetTop - nums.offsetTop - 60; });   // 選んである人が見えるところから
  const ok = main(mode === 'guest' ? 'このカードで交換する' : 'このカードに決めた！', () => busy(ok, msg, async () => {
    const r = normalizeCard({ ...src, name: d.name, oshi: d.oshi }, PLAYERS);
    if (!r.ok) { input.focus(); throw new Error(r.error); }
    change(x => {
      x.card = r.value;
      // カードを作る前に登録した友達とも「おそろい」を確かめる
      for (const k of x.order) if (x.friends[k] && sameOshi(publicView(r.value), x.friends[k])) x.friends[k].sameOshi = true;
    });
    if (mode === 'guest') { const f = S.friends[S.order[0]]; if (f?.sameOshi) await pairStage(f); startExchange(); return; }
    // 顔認証をやめた・電波がないときも、カードはこのスマホにできている。ホームへ進み、あとで保存できるようにする
    let why = ''; try { await saveCard(msg); } catch (e) { why = e.message; }
    go('home'); if (why) { note = why; render(); root.querySelector('.cd-later')?.scrollIntoView({ block: 'center' }); }
  }));
  const out = h('div', { class: 'cd-make' }, card,
    h('div', { class: 'card cd-panel cd-form' },
      h('label', { for: 'cdName' }, '名前', count), clearable(input), h('p', { class: 'cd-hint', id: 'cdNameHint' }, 'ニックネームで。本名は書かないでください'),
      h('p', { class: 'cd-lab' }, '推し'), nums, msg,
      h('div', { class: 'cd-row' }, ok),
      mode === 'first' && h('p', { class: 'cd-hint' }, '最後に顔認証を1回だけ。残りは、あとから少しずつ足せます'),
      mode === 'first' && h('p', { class: 'cd-hint' }, '中学生以下の方は、保護者と一緒に使ってください'),
      mode === 'first' && canPasskey() && backBtn()));
  count.textContent = `${[...d.name.trim()].length}/12`;
  return out;
}
const backBtn = () => { const m = msgEl(), b = btn('前に作ったカードを顔認証で開く', () => busy(b, m, async () => { await login(); go(S.scan ? 'scan' : 'home'); })); return h('div', {}, b, m); };
async function saveCard(m) {
  if (inApp() && !canPasskey()) throw new Error('この画面では顔認証を使えませんでした。SafariかChromeで開いてください');
  if (!navigator.onLine) throw new Error('いまは電波がありません。つながったら、もう一度お試しください');
  warm();   // 待たない（部品が読めないと、いつまでも終わらないので）。読めていなければ、読み直す
  const from = Date.now(); if (!ts.token) m.textContent = '確認しています…';
  try {
    while (!ts.token && Date.now() - from < (tsAsk ? 60000 : 10000)) { tsForm.classList.toggle('on', tsAsk); await new Promise(r => setTimeout(r, 150)); }
  } finally { tsForm.classList.remove('on'); }
  if (!ts.token) throw new Error('確認中です。少し待ってから、もう一度お試しください');
  if (Date.now() - from > 2500) throw new Error('確認できました。「顔認証で保存する」を押してください');   // 押してから時間がたつと、顔認証が出ないことがある
  m.textContent = ''; const t = ts.token; try { await register(t); } finally { ts.reset(); }
}
// まだ保存していないカード：顔認証をすすめる
function saveBox() {
  if (S.token) return null;
  const m = msgEl();
  if (S.keyed) { m.classList.add('ok'); return panel('もう一度、顔認証で開いてください', h('p', { class: 'cd-p' }, 'しばらく使っていなかったので、確認をお願いします。'), backBtn(), h('p', { class: 'cd-links' }, h('button', { type: 'button', class: 'cd-link cd-linkb', on: { click: restartDialog } }, 'どうしても開けないとき'))); }
  warm();
  const b = main('顔認証で保存する', () => busy(b, m, async () => { await saveCard(m); render(); }));
  if (note) m.textContent = note; m.classList.add('cd-later');
  return panel('カードを保存しましょう', h('p', { class: 'cd-p' }, '顔認証を1回すると、自分のカードと交換したカードが自動で保存されます。'), h('p', { class: 'cd-hint' }, '保存しないままだと、しばらく開かないうちに、スマホから消えることがあります'), h('div', { class: 'cd-row' }, b), m, backBtn());
}
// 保存が断られた・届いていないとき
function unsavedBox() {
  const why = unsaved(); if (!why) return null;
  const m = msgEl(), b = btn('もう一度送る', () => busy(b, m, async () => { await sync(); render(); }));
  return panel('まだ保存できていません', h('p', { class: 'cd-p' }, why), h('p', { class: 'cd-hint' }, 'このスマホの中には残っています'), h('div', { class: 'cd-row' }, b), m);
}
function newsBox() { const t = S.news; return t && panel('お知らせ', h('p', { class: 'cd-p' }, t), h('div', { class: 'cd-row' }, btn('わかりました', () => { change(x => { delete x.news; }); render(); }))); }
// Xのアプリ内など：Safari・Chrome で開く案内。引き継ぎの URL は、押したときだけ作る
function appBox() {
  if (!inApp() || S.token) return null;
  const m = msgEl(), row = h('div', { class: 'cd-row' }), url = () => PAGE + '#' + handoff();
  const copy = main('リンクをコピー', async () => { try { await navigator.clipboard.writeText(url()); m.classList.add('ok'); m.textContent = 'コピーしました。ほかの人には送らないでください'; } catch { m.textContent = 'コピーできませんでした。メニューから「ブラウザで開く」を選んでください'; } });
  row.append(main('ブラウザで開く準備をする', () => { history.replaceState(null, '', url()); row.replaceChildren(copy); m.classList.add('ok'); m.textContent = '準備ができました。メニューから「ブラウザで開く」を選ぶか、リンクをコピーしてSafariかChromeに貼ってください'; }));
  return panel('SafariかChromeで開いてください', h('p', { class: 'cd-p' }, 'この画面では、顔認証でカードを保存できないことがあります。名前・推し・読み取ったカードだけを、ブラウザに引き継げます。'), row, m);
}
function takeView() {
  const d = arg, o = d.oshi && (d.oshi.id ? byId.get(d.oshi.id)?.name : '箱推し');
  return [panel('続きから使いますか？', h('ul', { class: 'cd-edit' }, !S.card && d.name && h('li', { 'data-noi18n': '' }, d.name), !S.card && o && h('li', {}, o), d.scan && h('li', {}, '読み取ったカード')),
    h('p', { class: 'cd-p' }, '自分で開いたときだけ、続けてください。人からもらったリンクなら「使わない」を押してください。'),
    duo(btn('使わない', () => go('home'), 'cd-bk'), main('続きから使う', () => { useHandoff(d); go(S.scan ? 'scan' : 'home'); })))];
}

// ---- 後から足す項目 ----
const ITEMS = { name: '名前', oshi: '推し', style: '応援スタイル', bio: '自己紹介', acc: 'SNS・Webサイト', sign: 'サイン' };
const EXTRA = ['name', 'oshi', 'sign', 'style', 'bio', 'acc'];   // 「プロフィールを直す」に並べる順
const filled = { oshi: c => c.oshi !== null, style: c => !!c.style, bio: c => !!c.bio, acc: c => !!c.acc, sign: c => !!c.sign };
// SNS・Webサイトだけは、はじめて入れるとき「見せない」から始める（知らない人に渡ってしまわないように）
const showBox = (k, text = '交換するときに見せる') => { const i = h('input', { type: 'checkbox', checked: S.card.show[k] !== false && (k !== 'acc' || !!S.card.acc) }); return { on: () => i.checked, el: h('label', { class: 'cd-check' }, i, h('span', {}, text)) }; };


/**
 * 自分の言葉で書く欄（いつも見せておく）と、例の縦のリスト。どちらか1つが選ばれ、選ばれているほうがピンクになる。
 * rows：[値, 文字]、sel：選んである値（null＝自分の言葉）。欄に書く・欄を押すと自分の言葉、リストを押すと例が選ばれる（書いた文字は消さない）
 */
function pickOrWrite(label, rows, sel, value, max, msg) {
  let last = sel ?? rows[0][0];   // 欄が空のときに選ばれている例
  const written = () => i.value.trim() !== '', own = () => sel === null && written();
  const write = () => { sel = null; msg.textContent = ''; paint(); };
  const i = h('input', { type: 'text', id: 'cdOwn', autocomplete: 'off', enterkeyhint: 'done', value, on: { input: write, focus: write } });
  const count = h('span', { class: 'cd-count', 'data-noi18n': '' });
  const pick = v => () => { sel = last = v; msg.textContent = ''; paint(); };
  const list = rows.map(([v, t]) => [v, h('button', { type: 'button', class: 'cd-num cd-num-t', on: { click: pick(v) } }, t)]);
  const picked = () => (own() ? null : last);
  function paint() {
    list.forEach(([v, b]) => b.setAttribute('aria-pressed', String(v === picked())));
    i.classList.toggle('cd-own-on', own());
    count.textContent = `${[...i.value.trim()].length}/${max}`;
  }
  paint();
  return {
    els: [
      h('div', { class: 'cd-own' }, h('label', { for: 'cdOwn' }, '自分の言葉で書く', count), clearable(i), h('p', { class: 'cd-hint' }, '住所・学校・勤め先・連絡先は書かないでください')),
      h('p', { class: 'cd-or' }, 'リストから選ぶ'),
      h('div', { class: 'cd-nums cd-nums-all', role: 'group', 'aria-label': label }, list.map(x => x[1])),
    ],
    picked, text: () => i.value,
  };
}
const isApple = () => /iP(?:hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);   // iPad は Mac と名のる
function editor(k, done) {
  const c = S.card, msg = msgEl(), box = showBox(k);
  const save = fn => () => { try { fn(); } catch (e) { msg.textContent = e.message; } };
  const commit = fn => { setCard(x => { fn(x); x.show[k] = box.on(); }); done(); };
  if (k === 'name') {
    const count = h('span', { class: 'cd-count', 'data-noi18n': '' }), paint = () => { count.textContent = `${[...i.value.trim()].length}/12`; };
    const i = h('input', { type: 'text', id: 'cdName', autocomplete: 'off', enterkeyhint: 'done', value: c.name, on: { input: () => { msg.textContent = ''; paint(); } } }); paint();
    return [h('label', { class: 'cd-lab', for: 'cdName' }, '名前', count), clearable(i), h('p', { class: 'cd-hint' }, 'ニックネームで。本名は書かないでください'), msg,
      saveRow(save(() => { const r = checkName(i.value, PLAYERS); if (!r.ok) throw new Error(r.error); setCard(x => { x.name = r.value; }); done(); }))];
  }
  if (k === 'oshi') {
    let o = c.oshi; const list = oshiList(o, v => { o = v; }); list.classList.add('cd-nums-all');
    return [list, box.el, msg, saveRow(save(() => commit(x => { x.oshi = o; })))];
  }
  if (k === 'style') {
    const own = typeof c.style === 'string', w = pickOrWrite(ITEMS[k], [[0, 'まだ決めていない'], ...O.styles.filter(o => !o.off || o.id === c.style).map(o => [o.id, o.name])], own ? null : c.style, own ? c.style : '', STYLE_MAX, msg);
    return [...w.els, box.el, msg, saveRow(save(() => {
      if (w.picked() !== null) { commit(x => { x.style = w.picked(); }); return; }
      const r = checkStyle(w.text()); if (!r.ok) throw new Error(r.error);
      commit(x => { x.style = O.styles.find(o => !o.off && o.name === r.value)?.id || r.value || 0; });   // 一覧と同じ言葉なら、一覧から選んだのと同じに
    }))];
  }
  if (k === 'bio') {
    const ex = O.bios.find(b => checkBio(b).value === c.bio), own = !!c.bio && !ex;   // 保存すると「！」などが半角になるので、同じ形にしてからくらべる
    const w = pickOrWrite(ITEMS[k], [['', 'まだ決めていない'], ...O.bios.map(b => [b, b])], own ? null : ex || '', own ? c.bio : '', BIO_MAX, msg);
    return [...w.els, box.el, msg, saveRow(save(() => { const r = checkBio(w.picked() ?? w.text()); if (!r.ok) throw new Error(r.error); commit(x => { x.bio = r.value; }); }))];
  }
  if (k === 'sign') {
    const pad = signPad(c.sign, () => { msg.textContent = ''; });
    return [h('p', { class: 'cd-hint' }, 'わくの中に、指で大きく書いてください'), pad.el, box.el,
      h('p', { class: 'cd-hint' }, 'カード用に考えたサインにしてください。本名や、銀行・契約で使うサインは書かないでください'), msg,
      saveRow(save(() => { const v = pad.value(); if (v === null) throw new Error('もう少し大きく書いてください'); commit(x => { x.sign = v; }); }))];
  }
  if (k === 'acc') {
    const iPhone = isApple();
    const inputs = SNS_KEYS.map(n => [n, h('input', { type: 'text', id: `cdSns-${n}`, autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', enterkeyhint: 'done', value: c.acc?.[n] ? `@${c.acc[n]}` : '' })]);
    const web = h('input', { type: 'text', inputmode: 'url', id: 'cdWeb', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', enterkeyhint: 'done', value: c.acc?.web || '' });
    // コピーしたリンクを、押したときに1回だけ読み、合う欄に入れる（読んだ文字は残さない・送らない。保存は「保存する」を押したとき）
    // iPhone は、読む前にかならず小さな「ペースト」を出す（安全のための決まりで、ページからは消せない）。そのあいだ、ボタンの文字で次に押すものを知らせる
    const PASTE = 'コピーしたリンクを貼り付ける', told = msgEl(), paste = btn(PASTE, () => busy(paste, told, async () => {
      told.classList.remove('ok');
      if (iPhone) { paste.textContent = '下に出た「ペースト」を押してください'; paste.classList.add('cd-wait'); }
      const text = await navigator.clipboard.readText().catch(() => { throw new Error(iPhone ? 'まだ貼り付けていません。もう一度ボタンを押して、すぐ下に出る「ペースト」を押してください' : '貼り付けできませんでした。欄を長押しして、貼り付けてください'); })
        .finally(() => { paste.textContent = PASTE; paste.classList.remove('cd-wait'); });
      const r = sortLink(text); if (!r.ok) throw new Error(r.error);
      if (r.k === 'web') web.value = r.value; else inputs.find(([n]) => n === r.k)[1].value = `@${r.value}`;
      msg.textContent = ''; told.classList.add('ok'); told.textContent = r.k === 'web' ? 'Webサイトの欄に入れました' : `${snsName(r.k)}の欄に入れました`;
    }), 'cd-sub cd-paste');
    return [...(navigator.clipboard?.readText ? [h('p', { class: 'cd-hint' }, iPhone ? 'プロフィールのリンクをコピーしてから、ボタンを押し、続けて下に出る「ペースト」を押してください。合う欄に入ります' : 'プロフィールのリンクをコピーしてから押すと、合う欄に入ります'), paste, told] : []),
      h('p', { class: 'cd-hint' }, '自分で書くときは、@から始まる名前を入れてください'),
      ...inputs.flatMap(([n, i]) => [h('label', { class: 'cd-lab', for: i.id }, snsName(n)), clearable(i)]),
      h('label', { class: 'cd-lab', for: 'cdWeb' }, 'Webサイト'), clearable(web), h('p', { class: 'cd-hint' }, '自分のYouTubeやブログ、おすすめのサイトなどのURLを貼ってください。広告や紹介料が入るリンクは入れないでください'), box.el,
      h('p', { class: 'cd-hint' }, '自分のカードには、保存するとすぐ出ます。アイコンを押すとページが開くので、合っているか確かめてください。上の印を付けると相手にも渡り、相手がアカウントやサイトを開けます。渡したあとは取り消せません'),
      h('p', { class: 'cd-hint' }, '中学生以下の方は、入れる前に保護者と相談してください'), msg,
      saveRow(save(() => {
        const acc = {}; for (const [n, i] of inputs) { const r = checkSns(n, i.value); if (!r.ok) throw new Error(r.error); if (r.value) acc[n] = r.value; }
        const w = checkWeb(web.value); if (!w.ok) throw new Error(w.error); if (w.value) acc.web = w.value;
        commit(x => { x.acc = Object.keys(acc).length ? acc : null; });
      }))];
  }
}
const edit = k => dialog(ITEMS[k], close => editor(k, close), { foot: false });

// ---- 交換 ----
async function startExchange() {
  if (S.stopped) { go('home'); return; }
  if (!S.card.warned) {
    if (view !== 'show') { go('show', true); return; }
    const yes = await ask('QRを出す前に', '渡したカードは相手の手元に残り、取り消せません。見せる項目を確かめましたか？', 'QRを出す', '確かめる');
    if (yes !== true) return;
    setCard(c => { c.warned = true; });
  }
  if (view === 'home' && flip.isConnected) await turnOut(flip);
  go('qr');
}
function showView() {
  const c = S.card, preview = h('div', {}); const paint = () => preview.replaceChildren(ownEl()); paint();
  const rows = SHOW.filter(k => filled[k](c)).map(k => h('li', {}, h('label', { class: 'cd-check' }, h('input', { type: 'checkbox', checked: c.show[k] !== false, on: { change: e => { setCard(x => { x.show[k] = e.target.checked; }); paint(); } } }), h('span', {}, ITEMS[k]))));
  return [panel('見せる項目', h('p', { class: 'cd-hint' }, '名前は、いつも相手に渡ります'), rows.length > 0 && h('ul', { class: 'cd-ms' }, rows),
    arg ? duo(back(), main('QRを出す', startExchange)) : saveRow(() => go(stack.at(-2) || 'home'))),
    h('p', { class: 'cd-lab' }, '相手に渡るカード'), preview, h('p', { class: 'cd-links' }, safety())];
}
const qrEl = q => s('svg', { viewBox: `0 0 ${q.n + 8} ${q.n + 8}`, class: 'cd-qr', role: 'img', 'aria-label': 'QRコード', 'shape-rendering': 'crispEdges' }, s('rect', { width: q.n + 8, height: q.n + 8, fill: '#FFFFFF' }), s('path', { d: q.d, fill: '#000000' }));
const QR_SHOW = 30;   // QR を出しっぱなしにできる時間（分）
let qrTimer = 0, hideQr = null;
// スクショはページからは止められない。ほかのアプリに切りかえた・画面を閉じたときに、出しっぱなしのQRを隠す
document.addEventListener('visibilitychange', () => { if (document.hidden && view === 'qr') hideQr?.(); });
const backEl = toFront => {
  const box = h('div', { class: 'cdc-qr' });
  return { box, el: fitCard(putGlow(h('article', { class: 'cdc cdc-back' }, h('div', { class: 'cdc-b' }, h('span', { class: 'cdc-holo', 'aria-hidden': 'true' }),
    h('div', { class: 'cdc-c' }, h('p', { class: 'cdc-k' }, 'テゲサポカード'),
      h('p', { class: 'cdc-say' }, '相手のスマホのカメラで読んでもらってください'), box,
      h('p', { class: 'cdc-say' }, '会った人にだけ見せてください。このQRはSNSに載せないでください'), btn('もどる', toFront, 'cd-bk')))), glow())) };
};
/** カードの裏：交換用のQR。どこかを押すと表にもどる */
function qrSide() {
  if (backSide && flip.firstChild === backSide) return flip;
  const at = Date.now(), toFront = async () => { await turnOut(flip); if (view === 'qr') go('home'); }, { el, box } = backEl(toFront);
  backSide = el;
  el.addEventListener('click', e => { if (!e.target.closest('button')) toFront(); });
  const cover = t => { letSleep('qr'); clearTimeout(qrTimer); hideQr = null; box.replaceChildren(h('p', { class: 'cd-p' }, t), main('もう一度QRを出す', () => { backSide = null; flip.replaceChildren(); go('qr'); })); };
  hideQr = () => { if (backSide === el) cover('画面を離れたので、QRを隠しました'); };
  // 時計の分が変わるたびに、新しい QR に入れかえる（SNS に載せられた QR を、すぐ使えなくするため）。出しっぱなしは QR_SHOW 分まで
  const note = h('p', { class: 'cdc-say', hidden: true }, '項目が多いので、サインはこのQRに入っていません');
  box.after(note);
  const paint = async () => {
    const now = Date.now(), here = () => backSide === el && hideQr; if (!here()) return;
    if (now - at >= QR_SHOW * 60000) { note.hidden = true; cover('時間がたったので、QRを隠しました'); return; }
    clearTimeout(qrTimer); qrTimer = setTimeout(paint, 60000 - (now % 60000) + 20);
    const q = await fitQr(qrcode, PAGE + '#X', pen => encodeQr(S.card, now, pen)); if (!here()) return;
    box.replaceChildren(qrEl(q)); note.hidden = q.signed || !publicView(S.card).sign;
  };
  paint(); stayOn('qr');
  const key = document.activeElement?.classList.contains('cdc-tap');
  face(el, frontCard()); turnIn(flip);
  if (key) el.querySelector('.cd-bk').focus({ preventScroll: true });   // キーボードで開いた人が、続けて「もどる」を押せるように
  return flip;
}
/** いま見せる面。まわりの表示は、表でも裏でも同じ */
const sideEl = () => (view === 'qr' ? qrSide() : homeEl());
const pairEl = f => f.sameOshi && h('div', { class: 'cd-pair' }, h('h3', {}, 'おそろい'), h('ul', {}, h('li', {}, model(f).oshi?.name || '')));
const friendEl = (f, { link = false, ...o } = {}) => liveEl(model(f, { link }), o);
const NONE = { p: null, r: null, who: null, box: null, open: false };
let dec = NONE;   // 届いたカード。box：カードの入れ物（描き直しても同じものを使う）、open：めくったか
let got = {};     // いまの交換であったこと：lit（光が変わった）・f（登録したカード）・again（また会えた）・no（はじめての推しの番号）・pair（2人のユニ）
function scanView() {
  if (dec.p !== S.scan.p) {   // 署名と中身を確かめてから出す
    const p = S.scan.p;
    decodeQr(p, PLAYERS).then(async r => { dec = { ...NONE, p, r, who: r.ok ? await friendOf(r.pub) : null }; render(); });
    return [h('p', { class: 'cd-p' }, 'カードを確かめています…')];
  }
  const { r } = dec, end = () => { dec = NONE; change(x => { x.scan = null; }); go('home'); };
  const stop = (title, t) => [panel(title, h('p', { class: 'cd-p' }, t)), h('div', { class: 'cd-back' }, back(end))];
  if (r.why === 'old') return stop('このQRは、もう使えません', 'QRは、会って交換するものだけになりました。会ったときに、相手のカードのQRを読んでください');
  if (!r.ok) return r.why === 'new' ? stop('ページが新しくなっています', '一度閉じて、もう一度QRを読んでください') : stop('このQRは使えません', r.why === 'bad' ? 'カードに使えない文字や言葉が入っています' : 'QRが途中で切れているか、本物のカードではありません');
  if (!qrAlive(r.at, S.scan.at)) return stop('このQRは期限が切れています', 'QRは1分ごとに新しくなります。相手の画面のQRを、もう一度読んでください。何度も出るときは、スマホの時計が合っているか確かめてください');
  if (isMine(r.pub)) return stop('これはあなたのカードです', '友達のQRを読んでください');
  if (S.stopped) return stop('このカードは、いま使えません', '「テゲスタ！への連絡」からご連絡ください');
  const mine = S.card ? publicView(S.card) : null, at = S.scan.at, make = before => makeFriend(r.view, mine, D.matches, at, { before, rid: dec.who.rid }), m = msgEl();
  const ok = main('友達に登録', () => busy(ok, m, async () => {
    const who = await friendOf(r.pub), { before } = who;
    if (!before && S.order.length >= FRIEND_MAX) throw new Error(`交換したカードは${FRIEND_MAX}枚までです`);
    const x0 = before ? false : await isStopped(who.rid);
    if (x0) throw new Error('このカードは、いま登録できません');
    const g0 = glow(), had = oshiCount(), order = S.order, fk = setFriend(who, r.pub, make, x0 === false), f = S.friends[fk];
    got = { fk, before, order, lit: glow() > g0, f, again: (f.met || 1) > (before?.met || 1), no: f.oshi && !had.has(f.oshi.id) ? f.oshi : null, deep: f.oshi && had.has(f.oshi.id) && deepOf(oshiCount(), f) > deepOf(had, f) ? f.oshi : null, pair: duoShirts(mine, f) };
    dec = NONE;
    change(x => { x.scan = null; });
    if (f.sameOshi) await pairStage(f);
    go('next');
  }));
  const turn = async () => {
    if (dec.turning) return; const d = dec; d.turning = true;
    await turnOut(d.box); if (dec !== d) return;
    const c = friendEl(make(null)); d.open = true; d.box.replaceChildren(c); render(); turnIn(d.box, c);
    root.querySelector('.cd-duo .cd-main')?.focus({ preventScroll: true });
  };
  dec.box ??= h('div', { class: 'cd-flip' }, alive(giftEl(), { enter: true, tap: turn }));
  if (!dec.open) return [h('p', { class: 'cd-lab' }, 'カードが届きました！'), dec.box, solo('', duo(back(end), main('めくる', turn)))];
  return [h('p', { class: 'cd-lab' }, '届いたカード'), dec.box, solo('', h('p', { class: 'cd-p' }, 'この内容は、相手が自分で書いたものです'), duo(back(end), ok), m, h('p', { class: 'cd-links' }, safety()))];
}
/** いま持っているカードの、推しごとの人数（箱推しは 0） */
const oshiCount = () => {
  const n = new Map();
  for (const k of S.order) { const id = S.friends[k]?.oshi?.id; if (id !== undefined) n.set(id, (n.get(id) || 0) + 1); }
  return n;
};
/** 推しの呼び方：背番号、なければ名前（ジャーロくんなど）か「箱推し」 */
const oshiCall = o => (o.no ? `${o.no}番` : byId.get(o.id)?.name || '箱推し');
const deepOf = (n, f) => oshiLevel(n.get(f.oshi?.id) || 0);
/** 推しがちがう2人：左右からユニが寄ってきて並ぶ（同じときは pairStage） */
function duoShirts(mine, f) {
  if (!mine?.oshi || !f.oshi || f.sameOshi) return null;
  const a = model(mine).oshi, b = model(f).oshi, l = h('span', {}, shirt(a)), r = h('span', {}, shirt(b)), rank = o => (o.no ? 0x1000000 : o.id), one = rank(mine.oshi) <= rank(f.oshi), [x, y] = one ? [mine.oshi, f.oshi] : [f.oshi, mine.oshi];   // 背番号がないほうを先に言う
  if (!calm()) for (const [e, w] of [[l, -1], [r, 1]]) e.animate([{ transform: `translateX(${w * 140}px) rotate(${w * 24}deg)`, opacity: 0 }, { transform: `translateX(${w * -8}px) rotate(${w * -4}deg)`, opacity: 1, offset: 0.7 }, { transform: 'none', opacity: 1 }], { duration: 700, easing: 'ease-out', fill: 'backwards' });
  return h('div', { class: 'cd-duo2' }, h('div', { 'aria-hidden': 'true' }, l, r), h('p', { class: 'cd-p cd-big' }, x.no ? `${a.no}番と${b.no}番、そろいました！` : `${oshiCall(x)}と${oshiCall(y)}、そろいました！`));
}
// 推しが同じ：シャツがぶつかって背番号が飛び散る → 並べて写真を撮る画面（名前・自己紹介・QR は出さない）
async function pairStage(f) {
  const o = model(f).oshi, box = o.no === 0 && !o.mark, nos = box ? D.players.filter(p => !p.off).map(p => p.no) : o.mark ? [...o.name] : [o.no];
  await stage((next, move) => {
    const t = h('div', { class: 'cd-st-w' }, h('p', { class: 'cd-st-t' }, box ? '全員、推し！' : '推し、おんなじ！'), !box && h('p', { class: 'cd-st-n' }, o.name)), b = btn('次へ', next);
    if (!move) return [t, b];
    const l = h('div', { class: 'cd-st-l' }, shirt(o)), rr = h('div', { class: 'cd-st-r' }, shirt(o)), bits = Array.from({ length: 18 }, (_, i) => h('span', { class: 'cd-st-bit', 'aria-hidden': 'true' }, String(nos[i % nos.length])));
    const pink = h('div', { class: 'cd-st-bg' }); t.classList.add('cd-off'); b.classList.add('cd-off');
    (async () => {
      const w = innerWidth;
      await Promise.all([move.play(l, [{ transform: `translateX(-${w}px) rotate(-20deg)` }, { transform: 'none' }], 520, 'cubic-bezier(.6,0,.9,.6)'), move.play(rr, [{ transform: `translateX(${w}px) rotate(20deg)` }, { transform: 'none' }], 520, 'cubic-bezier(.6,0,.9,.6)')]);
      l.remove(); rr.remove(); pink.classList.add('on'); t.classList.remove('cd-off');
      bits.forEach((e, i) => { const a = i / bits.length * 6.283, d = 160 + (i % 3) * 90; e.classList.add('on'); move.play(e, [{ transform: 'translate(-50%,-50%) scale(.4)', opacity: 1 }, { transform: `translate(calc(-50% + ${Math.cos(a) * d}px), calc(-50% + ${Math.sin(a) * d * 1.3}px)) scale(1.3) rotate(${(i % 5 - 2) * 40}deg)`, opacity: 0 }], 1300, 'cubic-bezier(.1,.7,.4,1)').then(() => e.remove()); });
      move.play(t, [{ transform: 'scale(.5)' }, { transform: 'scale(1.12)' }, { transform: 'none' }], 420, 'ease-out');
      await move.wait(1400); b.classList.remove('cd-off');
    })();
    return [pink, ...bits, l, rr, t, b];
  }, move => (move ? 'cd-st-white' : 'cd-st-pinkbg'));
  await stage(next => {
    const pic = h('div', { class: 'cd-ph' }), tell = h('p', { class: 'cd-ph-t' }, 'スマホを並べて写真を撮ろう'), side = v => { pic.className = 'cd-ph' + (v ? ` cd-ph-${v}` : ''); pic.replaceChildren(shirt(o, '', v === 'l' ? '0 5 50 92' : v === 'r' ? '50 5 50 92' : '0 5 100 92')); tell.hidden = !!v; bs.forEach(([k, e]) => e.setAttribute('aria-pressed', String(k === v))); };
    const bs = [['l', '左用'], ['r', '右用']].map(([k, n]) => { const e = btn(n, () => side(e.getAttribute('aria-pressed') === 'true' ? '' : k), 'cd-ghost', { 'aria-pressed': 'false' }); return [k, e]; });
    side('');
    return [pic, tell, h('div', { class: 'cd-row cd-ph-b' }, bs.map(x => x[1]), btn('次へ', next, 'cd-ghost'))];
  }, 'cd-st-photo');
}
const nextView = () => [solo(got.again ? 'また会えましたね！' : '友達に登録しました！',
  got.again && h('p', { class: 'cd-met' }, `会うのは${got.f.met}回目`), got.again && h('p', { class: 'cd-hint' }, `はじめて会った日：${jpDate(got.f.first)}`),
  got.pair, got.no && h('p', { class: 'cd-p' }, `背番号あつめに、${oshiCall(got.no)}が入りました！`), got.deep && h('p', { class: 'cd-p' }, `背番号あつめの、${oshiCall(got.deep)}の色が濃くなりました！`),
  got.lit && !!S.card && h('p', { class: 'cd-p' }, 'カードの光が変わりました！'), h('p', { class: 'cd-p cd-big' }, '次は、あなたのカードを渡そう'), S.card && h('p', { class: 'cd-hint' }, 'もう渡していたら、続けてほかの人を読めます'),
  !S.card && h('p', { class: 'cd-p' }, '名前と推しだけで、すぐにカードができます。'), duo(btn('続けて読む', readDialog), main(S.card ? '自分のQRを出す' : '自分のカードを作る', () => (S.card ? startExchange() : go('guest'))))),
  h('p', { class: 'cd-links' }, h('button', { type: 'button', class: 'cd-link cd-linkb', on: { click: undo } }, '登録を取り消す')), bar()];
/** まちがえて登録したとき：前にも会った人なら今回の分だけを、はじめての人ならカードを外す */
async function undo() {
  const { fk, before, order } = got;
  const yes = await ask('登録を取り消しますか？', before ? '今回の分だけを取り消します。前に交換したカードは残ります。' : '届いたカードを外します。相手には伝わりません。', '取り消す', '取り消さない');
  if (yes !== true) return;
  undoFriend(fk, before, order); got = {}; saved = '登録を取り消しました'; go('home');
}

// ---- 交換したカード ----
function friendDialog(fk) {
  const f = S.friends[fk]; if (!f) return;
  dialog('交換したカード', close => {
    const memo = h('textarea', { rows: 3, maxLength: 200, id: 'cdMemo', 'data-noi18n': '' }, f.memo || ''); let t = 0;
    const put = () => { clearTimeout(t); if ((S.friends[fk]?.memo ?? '') !== memo.value && S.friends[fk]) setMemo(fk, memo.value); };
    memo.addEventListener('input', () => { clearTimeout(t); t = setTimeout(put, 600); }); memo.addEventListener('blur', put);
    return [friendEl(f, { enter: true, link: true }), pairEl(f),
      f.met && h('p', { class: 'cd-met' }, `会うのは${f.met}回目`),
      ...(f.met ? [['はじめて会った日：', f.first], ['最近会った日：', f.day]] : [['交換した日：', f.day]]).map(([t, day]) => h('p', { class: 'cd-hint' }, t, dayLine(day))),
      h('label', { class: 'cd-lab', for: 'cdMemo' }, '自分用メモ（相手には渡りません）'), clearable(memo), h('p', { class: 'cd-hint' }, '人を傷つけることは書かないでください'),
      f.rid && h('p', { class: 'cd-hint' }, '報告番号：', h('span', { 'data-noi18n': '' }, f.rid)),
      // 番号は URL に載せず、このタブの中だけで連絡フォームへ渡す（受け取るのは src/scripts/contactform.js）
      f.rid && h('p', { class: 'cd-links' }, h('a', { class: 'cd-link', href: root.dataset.contact, on: { click: () => { try { sessionStorage.setItem('tg:report', f.rid); } catch { /* 渡せないときは、番号を見て書いてもらう */ } } } }, 'このカードについて連絡する')),
      h('div', { class: 'cd-row' }, btn('このカードを消す', async () => { put(); const y = await ask('交換したカードを消しますか？', '元に戻せません。相手には伝わりません。', '消す', '消さない'); if (y) { dropFriend(fk); close(); } }))];
  });
}
let cond = { ...NO_FILTER }, more = false, shelf = 'cards', eye = null;   // cond：カード帳の探し方、more：しぼりこみを開いているか
// カード帳のカードの絵。画面に近いものだけ作り、遠くなったら外す（1,200枚あっても重くならないように）。作った絵は少しのあいだ取っておき、描き直しで消えないようにする
const made = new Map();
const smallCard = k => {
  const f = S.friends[k]; if (!f) return null;
  const m = model(f), id = JSON.stringify(m), old = made.get(k); made.delete(k);
  const e = old?.id === id ? old.e : cardEl(m); made.set(k, { id, e });
  if (made.size > 80) made.delete(made.keys().next().value);
  return e;
};
/** カード帳：もらったカードを並べる。会った日の順なら日ごとに分け、ほかの順なら続けて並べる */
function binder(list) {
  eye?.disconnect();
  eye = new IntersectionObserver(l => l.forEach(x => { if (!x.isIntersecting) x.target.replaceChildren(); else if (!x.target.firstChild) x.target.append(...[smallCard(x.target.dataset.fk)].filter(Boolean)); }), { rootMargin: '500px 0px' });
  const cell = k => {
    const f = S.friends[k], pic = h('span', { class: 'cd-bk-c', 'data-fk': k, 'aria-hidden': 'true' }); if (made.has(k)) pic.append(smallCard(k)); eye.observe(pic);
    return h('li', {}, h('button', { type: 'button', on: { click: () => friendDialog(k) } }, pic, h('span', { class: 'cd-fn', 'data-noi18n': '' }, f.name), f.met && h('span', { class: 'cd-fd' }, `会うのは${f.met}回目`)));
  };
  const grid = xs => h('ul', { class: 'cd-binder' }, xs.map(x => cell(x.k)));
  if (!['new', 'old'].includes(cond.sort)) return [grid(list)];
  const days = new Map(); for (const x of list) { const d = cond.sort === 'old' ? x.f.first || x.f.day : x.f.day; if (!days.has(d)) days.set(d, []); days.get(d).push(x); }
  return [...days].map(([d, xs]) => h('section', { class: 'cd-day' }, h('h3', {}, dayLine(d)), grid(xs)));
}
/** 背番号あつめ：いま持っているカードの推しに、色がつく。人数が多いほど濃い（oshiLevel の10段階）。人数の数字は出さない（選手の人気くらべにしない） */
function numbers() {
  const ids = oshiCount(), all = [...D.players.filter(p => !p.off || ids.has(p.id)), ...OTHERS, { id: 0, no: 0, name: '箱推し' }], n = all.filter(p => ids.has(p.id)).length;
  return [h('p', { class: 'cd-p cd-big' }, n === all.length ? '全部そろいました！' : `いま${n}つ`), h('p', { class: 'cd-hint' }, '交換した人の推しに、色がつきます。押すと、カードが並びます'),
    h('div', { class: 'cd-lg' }, h('span', {}, '1人'), ...OSHI_LINES.map((_, i) => h('i', { class: `cd-z${i + 1}`, 'aria-hidden': 'true' })), h('span', {}, '100人')),
    h('ul', { class: 'cd-zu' }, all.map(p => { const on = ids.has(p.id), kids = [shirt(p), h('span', {}, p.name), oshiLevel(ids.get(p.id)) === 10 && [1, 2, 3].map(i => s('svg', { viewBox: '0 0 100 100', class: `cd-zg cd-zg${i}`, 'aria-hidden': 'true' }, s('path', { d: GLINT })))];
      return h('li', { class: on ? `on cd-z${oshiLevel(ids.get(p.id))}` : '' }, on ? h('button', { type: 'button', on: { click: () => { cond = { ...NO_FILTER, oshi: String(p.id) }; shelf = 'cards'; render(); } } }, kids) : [...kids, h('span', { class: 'visually-hidden' }, 'まだ')]); }))];
}
function friendsBox() {
  if (!S.order.length) return view === 'friends' ? panel('交換したカード', h('p', { class: 'cd-p' }, 'まだありません。交換すると、ここに並びます。')) : null;
  const box = h('div', { class: 'cd-shelf' }), many = S.order.length > 7;
  const tabs = h('div', { class: 'cd-chips cd-tabs' }, [['cards', 'カード'], ['nos', '背番号あつめ']].map(([k, t]) => h('button', { type: 'button', 'aria-pressed': String(shelf === k), on: { click: () => { shelf = k; render(); } } }, t)));
  if (shelf === 'nos') { box.append(...numbers()); return panel('交換したカード', tabs, box); }
  const all = S.order.filter(k => S.friends[k]).map(k => indexCard(k, S.friends[k], { player: id => byId.get(id), match: d => byDay.get(d), style: styleName })), can = choices(all);
  for (const k of Object.keys(can)) if (cond[k] && !can[k].includes(cond[k])) cond[k] = '';   // 消したカードにしかなかった条件は外す
  const say = h('p', { class: 'cd-hint', role: 'status' }), clear = btn('条件を消す', () => { cond = { ...NO_FILTER, sort: cond.sort }; render(); }, 'cd-sub cd-clear');
  const open = h('button', { type: 'button', class: 'cd-btn cd-sub cd-more', 'aria-expanded': String(more), 'aria-controls': 'cdMore', on: { click: () => { more = !more; form.hidden = !more; open.setAttribute('aria-expanded', String(more)); } } });
  const paint = () => {
    const got = findCards(all, cond), n = filterCount(cond), on = n > 0 || !!cond.q.trim();
    open.textContent = n ? `しぼりこみ中（${n}つ）` : 'しぼる・並べかえる'; open.classList.toggle('on', n > 0);
    say.textContent = on ? (got.length ? `${got.length}枚見つかりました` : '合うカードがありません') : ''; say.hidden = !on; clear.hidden = !on;
    box.replaceChildren(...binder(got));
  };
  const set = (k, v) => { cond[k] = v; paint(); };
  const pick = (label, k, list, none = 'すべて') => list.length > 0 && h('label', {}, h('span', {}, label), h('select', { on: { change: e => set(k, e.target.value) } }, none && h('option', { value: '' }, none), list.map(([v, t, own]) => h('option', { value: v, selected: cond[k] === v, 'data-noi18n': !!own }, t))));
  const flag = (k, t, has) => has && h('button', { type: 'button', 'aria-pressed': String(cond[k]), on: { click: e => { set(k, !cond[k]); e.currentTarget.setAttribute('aria-pressed', String(cond[k])); } } }, t);
  const mine = new Set(O.styles.map(x => x.name)), oshi = id => { const f = all.find(x => String(x.f.oshi?.id) === id), o = model(f.f).oshi; return [id, o.no ? `${o.no} ${o.name}` : o.name]; };
  const form = h('div', { class: 'cd-find', id: 'cdMore', hidden: !more },
    pick('並び順', 'sort', [['new', '最近会った順'], ['old', 'はじめて会った順'], ['met', '会った回数が多い順'], ['name', '名前順'], ['no', '推しの背番号順']], ''),
    pick('推し', 'oshi', can.oshi.map(oshi)), pick('会った月', 'month', can.month.map(m => [m, `${Number(m.slice(0, 4))}年${Number(m.slice(5))}月`])),
    pick('試合の相手', 'opp', can.opp.map(x => [x, x])), pick('応援スタイル', 'style', can.style.map(x => [x, x, !mine.has(x)])),
    h('div', { class: 'cd-chips' }, flag('again', 'また会えた人', all.some(x => x.f.met)), flag('same', '推しがおそろい', all.some(x => x.f.sameOshi)), flag('memo', 'メモあり', all.some(x => x.f.memo))));
  let t = 0;
  const words = many && clearable(h('input', { type: 'search', placeholder: '名前・推し・相手・日付など', 'aria-label': 'カードを探す', value: cond.q, on: { input: e => { cond.q = e.target.value; clearTimeout(t); t = setTimeout(paint, 120); } } }));
  if (!many && !filterCount(cond)) cond = { ...NO_FILTER };
  paint();
  return panel('交換したカード', tabs, words, many && open, many && form, h('div', { class: 'cd-found' }, say, clear), box);
}

// ---- 画像でポスト ----
async function post(b, m) {
  await busy(b, m, async () => {
    const text = `テゲサポカードを作りました！\n会った時はQRで交換してください！\n${D.hashtags}`, url = D.postUrl;
    let file;
    try {
      file = await cardImage(myModel(), root.dataset.logo);
    } catch { throw new Error('画像を作れませんでした'); }
    if (touch && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], text: url ? `${text}\n${url}` : text }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    const a = h('a', { href: URL.createObjectURL(file), download: file.name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    m.classList.add('ok'); m.replaceChildren(h('span', {}, '画像を保存しました。投稿画面で添付してください。'), ' ', h('a', { class: 'cd-link', href: 'https://twitter.com/intent/tweet?' + new URLSearchParams({ text, ...(url ? { url } : {}) }), target: '_blank', rel: 'noopener noreferrer' }, 'Xを開く'));
  });
}
function postDialog() {
  dialog('画像でポスト', (close, foot) => {
    const m = msgEl(), b = main('画像を作る', () => post(b, m)); foot.append(b);
    return [cardEl({ ...myModel(), acc: [] }), h('p', { class: 'cd-hint' }, '画像にQRは入りません。交換は、会ったときに'), m, h('p', { class: 'cd-links' }, safety())];
  });
}

// ---- 設定 ----
let moveT = 0;
function moveDialog() {
  dialog('別のスマホに移す', (close, foot) => {
    const m = msgEl(), box = h('div', { class: 'cd-center' });
    const b = main('QRを作る', () => busy(b, m, async () => {
      const { code } = await api('move-new'); box.replaceChildren(qrEl(makeQr(qrcode, PAGE + '#M' + code, '')));
      b.textContent = '作り直す'; m.classList.add('ok'); m.textContent = '新しいスマホのカメラで読んでください。この画面は開いたままにしてください。使えるのは10分以内に1回だけです';
      watchMove();
    }));
    const stopMove = t => { clearTimeout(moveT); box.replaceChildren(h('p', { class: 'cd-p', role: 'status' }, t)); m.textContent = ''; foot.replaceChildren(back(close), b); };
    // 新しいスマホが読んだら、同じ番号かを見くらべてもらう。許可するまで、新しいスマホでは開けない
    const answer = (pin, ok) => busy(b, m, async () => { m.classList.remove('ok'); await api('move-ok', { pin, ok }); stopMove(ok ? '許可しました。新しいスマホの画面を見てください' : '止めました。カードは開かれていません。もう一度QRを作ってください'); });
    const watchMove = () => {
      clearTimeout(moveT);
      moveT = setTimeout(async () => {
        if (!box.isConnected) return;
        const d = document.hidden ? {} : await api('move-see').catch(() => ({})); if (!box.isConnected) return;
        if (d.gone) stopMove('QRの期限が切れました');
        else if (!d.pin) watchMove();
        else {
          m.textContent = ''; foot.replaceChildren(btn('ちがう', () => answer(d.pin, false), 'cd-bk'), main('同じなので許可する', () => answer(d.pin, true)));   // 見くらべている間は、まぎらわしいので「作り直す」を出さない
          box.replaceChildren(h('p', { class: 'cd-p', role: 'status' }, '新しいスマホに、この番号が出ていますか？'), h('p', { class: 'cd-pin', 'data-noi18n': '' }, d.pin),
            h('p', { class: 'cd-hint' }, '自分の新しいスマホの番号と同じときだけ、許可してください。人に頼まれて許可しないでください'));
        }
      }, 3000);
    };
    foot.append(b);
    return [h('p', { class: 'cd-secret' }, '人に見せない'), h('p', { class: 'cd-p' }, 'このQRは、自分の新しいスマホだけで読んでください。読んだあと、このスマホで許可すると開けます'),
      h('p', { class: 'cd-hint' }, 'いつもは、新しいスマホで「前に作ったカードを顔認証で開く」を押すだけで戻ります。それで開けないときの予備です'), box, m];
  });
}
function wipeDialog() {
  dialog('カードを全部消す', (close, foot) => {
    const how = () => h('p', { class: 'cd-links' }, link('スマホに残る顔認証の消し方', root.dataset.safety + '#delete'));
    const box = h('div', { class: 'cd-wipe' }), m = msgEl(), b = main('全部消す', () => busy(b, m, async () => {
      const keyed = S.keyed; await wipeAll(); if (!keyed) { close(); go('home'); return; }
      box.replaceChildren(h('p', { class: 'cd-p cd-big', role: 'status' }, 'カードを消しました'), h('p', { class: 'cd-p' }, 'スマホには、顔認証用の鍵（パスキー）が残っています。いらなければ、ご自分で消してください。'), how()); foot.replaceChildren(main('カードの画面へ', () => { close(); go('home'); }));
    }));
    if (S.keyed && !S.token) return [h('p', { class: 'cd-p' }, '先に、顔認証でカードを開いてください。'), backBtn(), h('p', { class: 'cd-links' }, h('button', { type: 'button', class: 'cd-link cd-linkb', on: { click: () => { close(); restartDialog(); } } }, 'どうしても開けないとき'))];
    foot.append(b); box.append(...[h('p', { class: 'cd-p' }, '元に戻せません。相手に渡したカードは残ります。自分のカード・交換したカード・メモが、このスマホとサーバーから消えます。'), S.keyed && how(), m].filter(Boolean)); return [box];
  });
}
// 別のスマホでカードを消した・パスキーを消したなどで、もう開けないとき。このスマホだけを空にして、作り直せるようにする
function restartDialog() {
  dialog('カードを開けないとき', (close, foot) => {
    const m = msgEl(), b = main('このスマホの中身を消す', () => busy(b, m, async () => { await closeHere(); close(); go('home'); })); foot.append(b);
    return [h('p', { class: 'cd-p' }, 'このスマホの中身を消して、はじめから作れるようにします。'), h('p', { class: 'cd-hint' }, 'まだ保存していないカードとメモは、元に戻せません。サーバーに保存したカードは消えないので、顔認証が使えるようになれば、また開けます'), m];
  });
}
function closeDialog() {
  dialog('このスマホから閉じる', (close, foot) => {
    const m = msgEl(), b = main('このスマホから閉じる', () => busy(b, m, async () => {
      if (pending()) { await sync(); if (pending() && b.dataset.sure !== '1') { b.dataset.sure = '1'; throw new Error('まだ保存できていないものがあります。もう一度押すと、その分は消えます'); } }
      await closeHere(); close(); go('home');
    }));
    foot.append(b);
    return [h('p', { class: 'cd-p' }, 'このスマホからカードの中身を消します。保存したカードは残り、顔認証でまた開けます。'), m];
  });
}
function othersDialog() {
  dialog('ほかのスマホを全部閉じる', (close, foot) => {
    const m = msgEl(), k = h('input', { type: 'checkbox' }), b = main('全部閉じる', () => busy(b, m, async () => { await closeOthers(k.checked); m.classList.add('ok'); m.textContent = '閉じました'; b.remove(); })); foot.append(b);
    return [h('p', { class: 'cd-p' }, 'ほかのスマホで開いているカードを、全部閉じます。そのスマホの中身は、次に電波が届いて、このページを開いたときに消えます。'), h('label', { class: 'cd-check' }, k, h('span', {}, 'ほかの顔認証も外す')),
      h('p', { class: 'cd-hint' }, '外すと、このスマホで使っている顔認証のほかでは開けなくなります。iCloudなどで同じ顔認証が入っている端末では、開けます'), m];
  });
}
// 1行に1つずつ並べる：項目の名前と、いまの中身
const rowsEl = l => h('ul', { class: 'cd-rows' }, l.filter(Boolean).map(([t, fn, v, own]) => h('li', {}, h('button', { type: 'button', on: { click: fn } }, h('span', { class: 'cd-rows-t' }, t), v !== undefined && h('span', { class: 'cd-rows-v' + (v ? '' : ' cd-rows-0'), 'data-noi18n': own && v ? '' : false }, v || 'まだ')))));
// 直す画面は「もどる」ではなく、いつも「保存する」で終わる（中身は、項目ごとに「保存する」を押したときに保存してある）
let fixFrom = null, saved = '';
const fixOf = c => JSON.stringify([c.name, c.oshi, c.style, c.bio, c.acc, c.sign, SHOW.map(k => c.show[k])]), fixed = () => fixFrom !== null && fixFrom !== fixOf(S.card);
function fixView() {
  const c = S.card, now = { name: c.name, oshi: c.oshi && (c.oshi.id === 0 ? '箱推し' : byId.get(c.oshi.id)?.name || `${c.oshi.no}`), style: styleName(c.style), bio: c.bio, acc: [...SNS_KEYS.filter(k => c.acc?.[k]).map(k => `@${c.acc[k]}`), c.acc?.web && webHost(c.acc.web)].filter(Boolean).join(' '), sign: c.sign ? 'あり' : '' };
  fixFrom ??= fixOf(c);
  return [panel('プロフィールを直す', rowsEl(EXTRA.map(k => [ITEMS[k], () => edit(k), now[k], k === 'name' || k === 'bio' || k === 'acc' || (k === 'style' && typeof c.style === 'string')])),
    saveRow(() => { saved = fixed() ? 'プロフィールを直しました' : ''; fixFrom = null; go('home'); })), panel('相手に渡す前に', rowsEl([['見せる項目', () => go('show')], ['設定', () => go('settings')]]))];
}
/** テスト用サイトだけ：カード帳を、たくさん交換した状態で試す */
/** カードの光を試しているとき、カードのすぐ下に出す：人数を押すと、その光に変わる */
const trialBox = () => panel('カードの光を試しています', h('p', { class: 'cd-hint' }, '人数を押すと、その人数のカードになります。交換したカードは増えません'),
  h('div', { class: 'cd-chips' }, [0, ...GLOW_LINES].map(n => h('button', { type: 'button', 'aria-pressed': String(n === trial), on: { click: () => { trial = n; render(); } } }, `${n}人`))),
  h('p', { class: 'cd-links' }, h('button', { type: 'button', class: 'cd-link cd-linkb', on: { click: () => { trial = null; render(); } } }, '試すのをおわる')));
const demoPanel = () => panel('テスト用', h('p', { class: 'cd-hint' }, '見本のカードを入れて、カード帳や検索を試せます。このスマホの中だけに入り、いつでも消せます。入れているあいだは、カードの光も変わります'),
  rowsEl([['カードの光を1000人まで試す', () => { trial = GLOW_LINES.at(-1); go('home'); }], [`見本のカードを${DEMO}枚入れる`, () => { putDemo(D.players, D.matches, O.styles, S.card.show.oshi === false ? null : S.card.oshi); openBook(); }], ['背番号あつめの色を10段階で試す', () => { putDemo(D.players, D.matches, O.styles, null, true); openBook('nos'); }], hasDemo() && ['見本のカードを消す', () => { dropDemo(); render(); }]]));
const openBook = (tab = 'cards') => { cond = { ...NO_FILTER }; more = false; shelf = tab; go('friends'); };
function settingsView() {
  const m = msgEl(), addPass = async () => { m.textContent = ''; m.classList.remove('ok'); try { await addKey(); m.classList.add('ok'); m.textContent = '足しました'; } catch (e) { m.textContent = e.message; } };
  return [panel('設定', rowsEl([S.token && ['別のスマホに移す', moveDialog], S.token && ['このスマホの顔認証を足す', addPass], S.token && ['このスマホから閉じる', closeDialog], S.token && ['ほかのスマホを全部閉じる', othersDialog], ['カードを全部消す', wipeDialog]]), m, h('p', { class: 'cd-links' }, link('困ったときは', root.dataset.contact))), D.test && demoPanel()];
}
// カードの下のボタン。tile：よく使うもの（アイコン・名前・ひとこと）、tool：たまに使うもの（アイコンと名前）。to は、押したときにすることか、ページの URL
const tile = (ic, name, sub, fn) => h('button', { type: 'button', class: 'cd-tile', on: { click: fn } }, h('span', { class: 'cd-tile-ic' }, icon(ic)), h('span', { class: 'cd-tile-n' }, name), h('span', { class: 'cd-tile-s' }, sub));
const tool = (ic, name, to) => h(typeof to === 'string' ? 'a' : 'button', { class: 'cd-tool', ...(typeof to === 'string' ? { href: to } : { type: 'button', on: { click: to } }) }, icon(ic), h('span', {}, name));
// 相手のQRを読む：カメラを開き、交換用のQRが見つかったら、届いたカードの画面へ進む
function readDialog() {
  let stop = () => {};
  const d = dialog('相手のQRを読む', close => {
    const video = h('video', { class: 'cd-cam', playsinline: true, muted: true, 'aria-label': 'カメラの映像' }), m = msgEl();
    video.muted = true;   // iPhone は、音なしと書いておかないと画面いっぱいに開いてしまう
    stop = watchQr(video, text => {
      const p = cardQr(text, PAGE); if (!p) { m.textContent = 'これは交換用のQRではありません'; return false; }
      change(x => { x.scan = { p: p.slice(0, 6001), at: Date.now() }; }); close(); go('scan'); return true;
    }, t => { video.remove(); m.textContent = t; d.querySelector('.cd-camsay').textContent = 'スマホのカメラアプリで相手のQRを読んでも、交換できます'; });
    return [video, h('p', { class: 'cd-p cd-camsay' }, '相手の画面のQRを、枠いっぱいに映してください'), m];
  });
  const away = () => { if (document.hidden && d.querySelector('video')?.srcObject) d.close(); };   // 映しているあいだに画面を離れたら、カメラを止める（許可を聞いているあいだは閉じない）
  document.addEventListener('visibilitychange', away);
  stayOn('cam');
  d.addEventListener('close', () => { stop(); letSleep('cam'); document.removeEventListener('visibilitychange', away); });
}
// 開いた画面：カードと、その下のボタンだけ。交換用のQRは、カードのタップで出す。知らせることがあるときだけ、カードのすぐ下に出す
function home() {
  const card = sideEl(), small = (t, fn) => h('button', { type: 'button', class: 'cd-link cd-linkb', on: { click: fn } }, t);
  if (S.stopped) return [card, panel('このカードは、いま使えません', h('p', { class: 'cd-p' }, '「テゲスタ！への連絡」からご連絡ください'), h('p', { class: 'cd-links' }, link('困ったときは', root.dataset.contact))), h('p', { class: 'cd-links' }, small('設定', () => go('settings')))];
  const done = saved && h('p', { class: 'cd-msg ok cd-saved', role: 'status' }, saved); saved = '';
  const left = toNext(swaps()), spark = () => s('svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true' }, s('path', { d: GLINT, fill: foilOf(glow() + 1)[0] }));   // きらきらは、次の光の色
  const hint = left > 0 && h('p', { class: 'cd-next' }, spark(), h('span', {}, `あと${left}人で、もっとキラキラに`), spark());
  const read = main([icon('camera'), h('span', {}, '相手のQRを読む')], readDialog); read.classList.add('cd-read');
  const faint = accOff() && h('p', { class: 'cd-hint cd-offsay' }, 'うすいアイコンは、相手には渡りません');
  const far = !navigator.onLine && h('p', { class: 'cd-hint cd-offsay', role: 'status' }, '電波がなくても、QRを見せる・読むはできます');
  return [card, faint, far, read, trial !== null ? trialBox() : S.order.length ? hint : steps(2), done, newsBox(), unsavedBox(), appBox() || saveBox(),
    h('div', { class: 'cd-tiles' },
      tile('pencil', 'プロフィールを直す', '推し・自己紹介など', () => { fixFrom = null; go('fix'); }),
      tile('cards', '交換したカード', S.order.length ? `${S.order.length}枚` : 'まだありません', () => openBook())),
    h('div', { class: 'cd-tools' }, tool('book', '遊び方', root.dataset.guide),
      tool('image', '画像でポスト', postDialog), tool('gear', '設定', () => go('settings')), tool('shield', '安心ガイド', root.dataset.safety))];
}
function moveView() {
  const m = msgEl(), b = main('自分のカードを開く', () => busy(b, m, async () => {
    const { wait, pin } = await useMove(arg);
    const p = h('div', { class: 'cd-center' }, h('p', { class: 'cd-p', role: 'status' }, '前のスマホの画面で、この番号と同じか確かめて、許可してください'), h('p', { class: 'cd-pin', 'data-noi18n': '' }, pin)); b.parentNode.before(p); b.remove();
    const look = () => setTimeout(async () => {
      if (!p.isConnected) return;
      try { if (await gotMove(wait)) { go('moved'); return; } } catch (e) { if (e.code !== 'net') { p.remove(); m.textContent = e.message; return; } }
      look();
    }, 3000);
    look();
  }));
  return [panel('前のスマホから移す', h('p', { class: 'cd-p' }, '自分の前のスマホで作ったQRなら、続けてください。人からもらったQRは開かないでください。'),
    S.card && h('p', { class: 'cd-p' }, 'このスマホにあるカードは、移したカードに置きかわります。'), duo(back(), b), m)];
}
function movedView() {
  const m = msgEl(), b = main('このスマホの顔認証を足す', () => busy(b, m, async () => { await addKey(); go('home'); }));
  return [panel('カードを移しました', h('p', { class: 'cd-p' }, '次からこのスマホの顔認証で開けるように、1回だけお願いします。'), duo(back(), b), m)];
}

function offView() {
  const m = msgEl(), b = S.token ? btn('カードを全部消す', wipeDialog) : canPasskey() && backBtn();
  return [panel('いまお休みしています', h('p', { class: 'cd-p' }, 'テゲサポカードは、いまお休みしています。保存したカードは残っています。顔認証で開いて、消すことはできます。'), h('div', { class: 'cd-row' }, b), m)];
}

function render() {
  if (document.querySelector('.cd-dlg[open], .cd-stage[open]')) return;   // 小さな窓を閉じたら描き直す
  if (view === 'home' && S.scan) view = 'scan';
  if (view === 'scan' && !S.scan) view = 'home';
  if (view === 'qr' && S.stopped) view = 'home';
  if (view === 'next' && !got.f) view = 'home';
  if (view !== 'qr') letSleep('qr');
  if (['home', 'qr', 'show', 'fix', 'settings', 'friends'].includes(view) && !S.card) { view = 'home'; stack = ['home']; }
  const parts = off ? offView() : view === 'scan' ? [appBox(), ...scanView()] : view === 'next' ? nextView() : view === 'take' ? takeView() : view === 'move' ? moveView() : view === 'moved' ? movedView()
    : view === 'guest' && !S.card ? [maker('guest')] : !S.card ? [appBox(), !S.order.length && steps(1), maker('first'), friendsBox(), h('p', { class: 'cd-links' }, safety(), link('困ったときは', root.dataset.contact))]
    : view === 'show' ? showView() : view === 'fix' ? fixView() : view === 'settings' ? settingsView() : view === 'friends' ? [friendsBox()] : home();
  if (!off && S.card && ['settings', 'friends'].includes(view)) parts.push(bar());
  root.replaceChildren(...parts.flat().filter(Boolean));
}

// # より後ろの中身を受け取り、すぐ URL から消す（履歴に残さない）
function takeHash() {
  const x = location.hash.slice(1), k = x[0];
  if (!/^[XMD].{15,}/.test(x)) return false;
  history.replaceState(null, '', location.pathname + location.search);
  const body = x.slice(1);
  if (k === 'X') { change(s0 => { s0.scan = { p: body.slice(0, 6001), at: Date.now() }; }); view = 'scan'; }
  if (k === 'M') { view = 'move'; arg = body; }
  if (k === 'D') { arg = readHandoff(body); view = arg ? 'take' : 'home'; }
  return true;
}
watch(() => { if (!['guest', 'first', 'move', 'moved', 'take'].includes(view) && !root.contains(document.activeElement?.closest?.('input,textarea,select'))) render(); });
// やめたもの（グッズ・SNS用QR・ひなたプレーヤーの番号）の分が残っていたら消す（スマホの中と、つぎの保存でサーバーからも）
const OLD = ['goods', 'give', 'want', 'sameGoods', 'sk', 'ln', 'link', 'sns', 'lk', 'sday', 'hp', 'hpAsk'];
const dropOld = () => {
  const old = x => !!x && OLD.some(k => k in x), cut = x => { for (const k of OLD) delete x[k]; };
  if (!S.cand && ![S.card, S.draft, ...Object.values(S.friends)].some(old)) return;
  change(s => { delete s.cand; if (old(s.draft)) cut(s.draft); if (old(s.card)) { cut(s.card); s.dirty = true; } for (const [k, f] of Object.entries(s.friends)) if (old(f)) { cut(f); s.dirtyF = [...new Set([...s.dirtyF, k])]; } });
};
for (const e of ['online', 'offline']) addEventListener(e, () => { if (view === 'home') render(); });
keepPage(root.dataset.sw);
tsForm.prepend(h('p', { class: 'cd-ts-say', role: 'status' }, 'ボット対策の確認です。チェックを入れてください'));
ready().then(() => { dropOld(); takeHash(); base(); render(); refresh(); });
addEventListener('hashchange', () => { if (takeHash()) { base(); document.querySelectorAll('.cd-dlg[open]').forEach(d => d.close()); render(); } });
// お休みかどうか。5分以内に聞いていれば、もう聞かない（QRを読むたびにページが開くので）
const setOn = d => { off = !d.on; if (off) render(); };
if (S.st && S.st.on && Date.now() - S.st.at < 5 * 60000) setOn(S.st);
else api('status', {}, { get: true }).then(d => { change(x => { x.st = { on: d.on, at: Date.now() }; }); setOn(d); }).catch(() => { /* つながらないときは、そのまま使う */ });
