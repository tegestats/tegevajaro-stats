// テゲサポカードの画面（/card/）。計算は src/lib/cardcore.js、保存と顔認証は store.js、カードの絵は view.js
import qrcode from 'qrcode-generator';
import {
  SHOW,
  PRE,
  normalizeCard,
  publicView,
  sameOshi,
  titleKey,
  titleText,
  statsSince,
  encodeQr,
  decodeQr,
  qrAlive,
  makeFriend,
  dateOf,
  todayNo,
  QR_MINUTES,
  FRIEND_MAX,
} from '../lib/cardcore.js';
import { checkName, checkBio, checkStyle, checkHinata, STYLE_MAX, BIO_MAX } from '../lib/cardtext.js';
import { PLAYERS } from '../lib/cardnames.js';
import { mountTs } from '../scripts/ts.js';
import { stage } from './stage.js';
import { touch } from '../scripts/postimage.js';
import { makeQr } from './qr.js';
import { h, s, cardEl, shirt, cardImage } from './view.js';
import { alive, turnOut, turnIn } from './shine.js';
import {
  S,
  change,
  watch,
  ready,
  friendOf,
  setApi,
  api,
  setCard,
  setFriend,
  setMemo,
  dropFriend,
  sync,
  refresh,
  inApp,
  canPasskey,
  register,
  addKey,
  login,
  useMove,
  wipeAll,
  handoff,
  readHandoff,
  useHandoff,
  unsaved,
  pending,
  isMine,
  isStopped,
  closeHere,
  closeOthers,
} from './store.js';

const root = document.getElementById('cardApp'),
  D = JSON.parse(document.getElementById('card-data').textContent),
  O = D.options;
setApi(root.dataset.api);
const ts = mountTs(document.getElementById('cardTs'), 'card');
const byDay = new Map(D.matches.map(m => [m.day, m])),
  byId = new Map(D.players.map(p => [p.id, p]));
const styleName = v => (typeof v === 'string' ? v : O.styles.find(x => x.id === v)?.name || ''); // 一覧の番号か、自分の言葉
const jpDate = day => {
  const [y, m, d] = dateOf(day).split('-').map(Number);
  return `${y}/${m}/${d}`;
};
const played = m => m.gf !== null;
const PAGE = location.origin + location.pathname;
let off = false,
  view = 'home',
  arg = null,
  note = '';

const norm = x =>
  x
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));

// ---- 部品 ----
const btn = (label, fn, cls = 'cd-sub', props = {}) =>
  h('button', { type: 'button', class: 'cd-btn ' + cls, on: { click: fn }, ...props }, label);
const main = (label, fn, props) => btn(label, fn, 'cd-main', props);
const link = (label, href) => h('a', { class: 'cd-link', href }, label);
const safety = () => link('安心して使うために', root.dataset.safety);
const panel = (title, ...kids) =>
  h('section', { class: 'card cd-panel' }, title && h('h2', { class: 'links-h' }, title), ...kids);
// 画面の行き来：開いた順に stack に積む。画面の「もどる」も、スマホやブラウザの「戻る」も、1つ前の画面へ
const ONCE = new Set(['scan', 'next', 'take', 'move', 'moved', 'guest', 'qr']); // 用が済んだら戻らない画面（次の画面と入れかえる）
let stack = ['home'],
  skip = false;
// カードの表と裏の行き来では、カードだけを入れかえる（まわりは描き直さず、画面も動かさない）。ほかの画面へは、その先頭へ
const FACES = new Set(['home', 'qr']);
history.scrollRestoration = 'manual'; // 「戻る」でブラウザが画面を動かさないように
const open = v => {
  const flat = FACES.has(view) && FACES.has(v) && flip.isConnected && S.card && !S.stopped && !S.scan && !off;
  view = v;
  if (flat) {
    sideEl();
    return;
  }
  if (v !== 'qr') {
    clearTimeout(qrTimer);
    hideQr = null;
    if (v !== 'home') backSide = null;
  }
  note = '';
  render();
  root.scrollIntoView({ block: 'start' });
};
const base = () => {
  stack = [view];
  history.replaceState({ cd: 0, v: view }, '');
};
const go = (v, a = null) => {
  const i = stack.lastIndexOf(v),
    top = stack.at(-1);
  arg = a;
  if (i >= 0) {
    const n = stack.length - 1 - i;
    stack.length = i + 1;
    if (n) {
      skip = true;
      setTimeout(() => {
        skip = false;
      }, 600);
      history.go(-n);
    }
  } else if (ONCE.has(top) || (top === 'show' && v === 'qr')) {
    stack[stack.length - 1] = v;
    history.replaceState({ cd: stack.length - 1, v }, '');
  } else {
    stack.push(v);
    history.pushState({ cd: stack.length - 1, v }, '');
  }
  open(v);
};
addEventListener('popstate', e => {
  if (skip) {
    skip = false;
    return;
  }
  const d = e.state?.cd;
  if (d === undefined) return;
  const dlg = [...document.querySelectorAll('.cd-dlg[open], .cd-stage[open]')];
  if (dlg.length) {
    dlg.forEach(x => x.close());
    history.pushState({ cd: stack.length - 1, v: view }, '');
    return;
  } // 小さな窓が開いているときは、窓だけ閉じる
  if (d === stack.length) stack.push(e.state.v);
  else stack.length = Math.min(d + 1, stack.length);
  arg = null;
  open(stack.at(-1));
});
/** 「もどる」：どの画面でも左上のここだけ。下に別の「おわる」「やめる」は置かない */
const bar = (fn = () => go(stack.at(-2) || 'home')) => h('div', { class: 'cd-back' }, btn('もどる', fn, 'cd-bk'));
// 開いたときは見出しに合わせる（入力欄に合うと、スマホでキーボードが出て見づらい）
/** back: false … 直す窓。「もどる」は出さず、中の「保存する」で閉じる */
function dialog(title, build, { back = true } = {}) {
  const d = h('dialog', { class: 'cd-dlg', 'aria-label': title }),
    close = () => d.close();
  d.append(
    h(
      'div',
      { class: 'cd-dlg-h' },
      back && btn('もどる', close, 'cd-bk'),
      h('h2', { class: 'links-h', tabindex: '-1', autofocus: true }, title),
    ),
    ...[build(close)].flat().filter(Boolean),
  );
  d.addEventListener('close', () => {
    d.remove();
    render();
  });
  d.addEventListener('click', e => {
    if (e.target === d) close();
  });
  document.body.append(d);
  d.showModal();
  return d;
}
/** 直す画面の終わり：ピンクの「保存する」を幅いっぱいに。どの直す画面でも同じ */
const saveRow = (fn, ...more) => h('div', { class: 'cd-row cd-save' }, main('保存する', fn), ...more);
/** はい・いいえを聞く。答えずに閉じたら null */
const ask = (title, text, yes, no) =>
  new Promise(ok => {
    let v = null;
    const d = dialog(title, close => [
      h('p', { class: 'cd-p' }, text),
      h(
        'div',
        { class: 'cd-row' },
        main(yes, () => {
          v = true;
          close();
        }),
        btn(no, () => {
          v = false;
          close();
        }),
      ),
    ]);
    d.addEventListener('close', () => ok(v));
  });
const busy = async (b, msg, fn) => {
  b.disabled = true;
  msg.textContent = '';
  try {
    await fn();
  } catch (e) {
    msg.textContent = e.message;
  } finally {
    b.disabled = false;
  }
};
const msgEl = () => h('p', { class: 'cd-msg', role: 'status' });

/** カードの中身 → 見た目の材料。until：試合数をこの日で止める */
function model(v, { stats, title, sample = false } = {}) {
  const p = v.oshi?.id ? byId.get(v.oshi.id) : null,
    first = v.first !== undefined && v.first !== null;
  const st = first ? stats || statsSince(D.matches, v.first, todayNo()) : null,
    m = first && v.first !== PRE ? byDay.get(v.first) : null;
  return {
    name: v.name,
    sample,
    title: titleText(title || titleKey(v), O.styles),
    hp: v.hp || null,
    oshi: !v.oshi
      ? null
      : v.oshi.id
        ? { no: p?.no ?? v.oshi.no, pos: p?.pos || '', name: p?.name || `背番号${v.oshi.no}` }
        : { no: 0, pos: '', name: '箱推し' },
    firstLine: !first
      ? ''
      : v.first === PRE
        ? 'J参入の前から見ています'
        : `はじめての試合：${jpDate(v.first)}${m ? ` ${m.opp}戦` : ''}`,
    stat: st ? { from: v.first === PRE ? 'J参入から' : 'あの日から', p: st.p, w: st.w, g: st.g } : null,
    style: styleName(v.style),
    own: typeof v.style === 'string',
    bio: v.bio || '',
  };
}
// 自分のカードの画面とポスト用の画像だけに、交換した枚数を小さく出す（相手には渡さない。0枚のときは出さない）
const myModel = () => ({ ...model(publicView(S.card)), swaps: S.order.length });
const ownEl = (o = {}) => cardEl(model(publicView(S.card)), o);
const liveEl = (m, o = {}) => alive(cardEl(m, o), { enter: o.enter, delay: o.enter && m.hp ? 1400 : 0 });
// 自分のカードは、表（カード）と裏（交換用のQR）の1枚。画面を作り直しても同じ入れ物を使い続ける（動きが途中で切れないように）
const flip = h('div', { class: 'cd-flip' });
let homeCard = null,
  homeKey = '',
  backSide = null;
const frontCard = () => {
  const m = myModel(),
    k = JSON.stringify([m, S.stopped]);
  if (k !== homeKey || !homeCard) {
    homeCard = alive(cardEl(m, { enter: true }), {
      enter: true,
      delay: m.hp ? 1400 : 0,
      tap: S.stopped ? null : () => startExchange(),
    });
    if (!S.stopped)
      homeCard
        .querySelector('.cdc-b')
        .append(h('button', { type: 'button', class: 'cdc-tap' }, 'タップするとQRが出ます'));
    homeKey = k;
  }
  return homeCard;
};
// 見えていない面も重ねて置いておき、表と裏をいつも同じ大きさにする（高いほうにそろう）
const face = (on, under) => {
  on.classList.remove('cd-under');
  under?.classList.add('cd-under');
  flip.replaceChildren(...[on, under].filter(Boolean));
};
const homeEl = () => {
  const card = frontCard(),
    from = backSide;
  backSide = null;
  if (flip.firstChild !== card) face(card, S.stopped ? null : backEl(() => {}).el);
  if (from) turnIn(flip, card);
  return flip;
};
const matchLine = (day, { score = true } = {}) => {
  const m = byDay.get(day);
  if (!m) return null;
  // 負けた試合はスコアを出さない
  const sc = score && played(m) && m.gf >= m.ga ? ` ${m.gf}-${m.ga}` : '';
  return h('span', {}, `${jpDate(day)} ${m.opp}戦（${m.ha === 'H' ? 'ホーム' : 'アウェイ'}）${sc}`);
};

// ---- カード作り（名前と推しだけ） ----
const SAMPLE = 'テゲ太郎';
function maker(mode) {
  const edit = mode === 'edit',
    src = edit ? S.card : S.draft,
    d = { ...src, name: src.name, oshi: src.oshi };
  const view0 = () => ({
    ...publicView({ ...d }),
    name: checkName(d.name, PLAYERS).ok ? checkName(d.name, PLAYERS).value : SAMPLE,
  });
  let card = cardEl(model(view0(), { sample: !d.name }));
  const msg = msgEl(),
    count = h('span', { class: 'cd-count', 'data-noi18n': '' });
  const paint = () => {
    const n = cardEl(model(view0(), { sample: !checkName(d.name, PLAYERS).ok }));
    card.replaceWith(n);
    card = n;
    count.textContent = `${[...d.name.trim()].length}/12`;
    if (!edit)
      change(x => {
        x.draft = { ...x.draft, name: d.name, oshi: d.oshi };
      });
  };
  const input = h('input', {
    type: 'text',
    id: 'cdName',
    autocomplete: 'off',
    enterkeyhint: 'done',
    placeholder: SAMPLE,
    value: d.name,
    'aria-describedby': 'cdNameHint',
    on: {
      input: () => {
        d.name = input.value;
        const r = checkName(d.name, PLAYERS);
        msg.textContent = d.name.trim() && !r.ok ? r.error : '';
        paint();
      },
    },
  });
  // 推し：null＝まだ決めていない、id 0＝箱推し
  const same = o => (o === null ? d.oshi === null : d.oshi?.id === o.id);
  const pick = (o, label) =>
    h(
      'button',
      {
        type: 'button',
        class: 'cd-num',
        'aria-label': o?.id ? `${o.no} ${label}` : label,
        'aria-pressed': String(same(o)),
        on: {
          click: e => {
            d.oshi = o && { id: o.id, no: o.no };
            nums.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
            paint();
          },
        },
      },
      shirt(o || { no: null }),
      h('span', {}, label),
    );
  const nums = h(
    'div',
    { class: 'cd-nums', role: 'group', 'aria-label': '推し' },
    pick(null, 'まだ決めていない'),
    pick({ id: 0, no: 0 }, '箱推し'),
    D.players.filter(p => !p.off || p.id === d.oshi?.id).map(p => pick(p, p.name)),
  );
  requestAnimationFrame(() => {
    const b = nums.querySelector('[aria-pressed="true"]');
    if (b) nums.scrollTop = b.offsetTop - nums.offsetTop - 60;
  }); // 選んである人が見えるところから
  const ok = main(edit ? '保存する' : mode === 'guest' ? 'このカードで交換する' : 'このカードに決めた！', () =>
    busy(ok, msg, async () => {
      const r = normalizeCard({ ...src, name: d.name, oshi: d.oshi }, PLAYERS);
      if (!r.ok) {
        input.focus();
        throw new Error(r.error);
      }
      if (edit) {
        setCard(c => {
          c.name = r.value.name;
          c.oshi = r.value.oshi;
        });
        go('fix');
        return;
      }
      change(x => {
        x.card = r.value;
        // カードを作る前に登録した友達とも「おそろい」を確かめる
        for (const k of x.order)
          if (x.friends[k] && sameOshi(publicView(r.value), x.friends[k])) x.friends[k].sameOshi = true;
      });
      if (mode === 'guest') {
        const f = S.friends[S.order[0]];
        if (f?.sameOshi) await pairStage(f);
        startExchange();
        return;
      }
      await saveCard();
      go('home');
    }),
  );
  const out = h(
    'div',
    { class: 'cd-make' },
    card,
    h(
      'div',
      { class: 'card cd-panel cd-form' },
      h('label', { for: 'cdName' }, '名前', count),
      input,
      h('p', { class: 'cd-hint', id: 'cdNameHint' }, 'ニックネームで。本名は書かないでください'),
      h('p', { class: 'cd-lab' }, '推し'),
      nums,
      msg,
      h('div', { class: 'cd-row' + (edit ? ' cd-save' : '') }, ok),
      mode === 'first' && h('p', { class: 'cd-hint' }, '最後に顔認証を1回だけ。残りは、あとから少しずつ足せます'),
      mode === 'first' && h('p', { class: 'cd-hint' }, '中学生以下の方は、保護者と一緒に使ってください'),
      mode === 'first' && canPasskey() && backBtn(),
    ),
  );
  count.textContent = `${[...d.name.trim()].length}/12`;
  return out;
}
const backBtn = () => {
  const m = msgEl(),
    b = btn('前に作ったカードを顔認証で開く', () =>
      busy(b, m, async () => {
        await login();
        go(S.scan ? 'scan' : 'home');
      }),
    );
  return h('div', {}, b, m);
};
async function saveCard() {
  if (inApp() && !canPasskey()) throw new Error('この画面では顔認証を使えませんでした。SafariかChromeで開いてください');
  await ts.render();
  for (let i = 0; i < 40 && !ts.token; i++) await new Promise(r => setTimeout(r, 150));
  if (!ts.token) throw new Error('確認中です。少し待ってから、もう一度お試しください');
  const t = ts.token;
  try {
    await register(t);
  } finally {
    ts.reset();
  }
}
// まだ保存していないカード：顔認証をすすめる
function saveBox() {
  if (S.token) return null;
  const m = msgEl();
  if (S.keyed) {
    m.classList.add('ok');
    return panel(
      'もう一度、顔認証で開いてください',
      h('p', { class: 'cd-p' }, 'しばらく使っていなかったので、確認をお願いします。'),
      backBtn(),
    );
  }
  const b = main('顔認証で保存する', () =>
    busy(b, m, async () => {
      await saveCard();
      render();
    }),
  );
  if (note) m.textContent = note;
  return panel(
    'カードを保存しましょう',
    h('p', { class: 'cd-p' }, '顔認証を1回すると、自分のカードと交換したカードが自動で保存されます。'),
    h('div', { class: 'cd-row' }, b),
    m,
    backBtn(),
  );
}
// 保存が断られた・届いていないとき
function unsavedBox() {
  const why = unsaved();
  if (!why) return null;
  const m = msgEl(),
    b = btn('もう一度送る', () =>
      busy(b, m, async () => {
        await sync();
        render();
      }),
    );
  return panel(
    'まだ保存できていません',
    h('p', { class: 'cd-p' }, why),
    h('p', { class: 'cd-hint' }, 'このスマホの中には残っています'),
    h('div', { class: 'cd-row' }, b),
    m,
  );
}
function newsBox() {
  const t = S.news;
  return (
    t &&
    panel(
      'お知らせ',
      h('p', { class: 'cd-p' }, t),
      h(
        'div',
        { class: 'cd-row' },
        btn('わかりました', () => {
          change(x => {
            delete x.news;
          });
          render();
        }),
      ),
    )
  );
}
// Xのアプリ内など：Safari・Chrome で開く案内。引き継ぎの URL は、押したときだけ作る
function appBox() {
  if (!inApp() || S.token) return null;
  const m = msgEl(),
    row = h('div', { class: 'cd-row' }),
    url = () => PAGE + '#' + handoff();
  const copy = main('リンクをコピー', async () => {
    try {
      await navigator.clipboard.writeText(url());
      m.classList.add('ok');
      m.textContent = 'コピーしました。ほかの人には送らないでください';
    } catch {
      m.textContent = 'コピーできませんでした。メニューから「ブラウザで開く」を選んでください';
    }
  });
  row.append(
    main('ブラウザで開く準備をする', () => {
      history.replaceState(null, '', url());
      row.replaceChildren(copy);
      m.classList.add('ok');
      m.textContent =
        '準備ができました。メニューから「ブラウザで開く」を選ぶか、リンクをコピーしてSafariかChromeに貼ってください';
    }),
  );
  return panel(
    'SafariかChromeで開いてください',
    h(
      'p',
      { class: 'cd-p' },
      'この画面では、顔認証でカードを保存できないことがあります。名前・推し・読み取ったカードだけを、ブラウザに引き継げます。',
    ),
    row,
    m,
  );
}
function takeView() {
  const d = arg,
    o = d.oshi && (d.oshi.id ? byId.get(d.oshi.id)?.name : '箱推し');
  return [
    panel(
      '続きから使いますか？',
      h(
        'ul',
        { class: 'cd-edit' },
        !S.card && d.name && h('li', { 'data-noi18n': '' }, d.name),
        !S.card && o && h('li', {}, o),
        d.scan && h('li', {}, '読み取ったカード'),
      ),
      h(
        'p',
        { class: 'cd-p' },
        '自分で開いたときだけ、続けてください。人からもらったリンクなら「使わない」を押してください。',
      ),
      h(
        'div',
        { class: 'cd-row' },
        main('続きから使う', () => {
          useHandoff(d);
          go(S.scan ? 'scan' : 'home');
        }),
        btn('使わない', () => go('home')),
      ),
    ),
  ];
}

// ---- 後から足す項目 ----
const ITEMS = {
  oshi: '推し',
  first: 'はじめての試合',
  m: '行った試合',
  style: '応援スタイル',
  bio: '自己紹介',
  hp: 'ひなたプレーヤー',
};
const EXTRA = ['first', 'm', 'style', 'bio', 'hp']; // 「プロフィールを直す」に並べる順
const filled = {
  oshi: c => c.oshi !== null,
  first: c => c.first !== null,
  m: c => c.m.length > 0,
  style: c => !!c.style,
  bio: c => !!c.bio,
  hp: c => !!c.hp,
};
const showBox = (k, text = '交換するときに見せる') => {
  const i = h('input', { type: 'checkbox', checked: S.card.show[k] });
  return { on: () => i.checked, el: h('label', { class: 'cd-check' }, i, h('span', {}, text)) };
};

function addDays(c, days, yes) {
  const m = new Set(c.m),
    ms = new Set(c.ms);
  for (const d of days) {
    if (!m.has(d)) {
      m.add(d);
      if (yes) ms.add(d);
    }
  }
  c.m = [...m].sort((a, b) => a - b);
  c.ms = [...ms].sort((a, b) => a - b);
}
/** 行った試合を足す。はじめて登録したときに1回だけ、見せ合うかを聞く */
async function went(days) {
  if (!days.length) return;
  setCard(c => addDays(c, days, c.mDef));
  if (S.card.mAsk) return;
  const yes = await ask(
    '一緒だった試合を見せ合いますか？',
    '交換した相手も「見せる」にした試合だけが、お互いのカードに出ます。見せると、いつどこにいたかが相手に伝わります。あとから1試合ずつ変えられます。',
    '見せ合う',
    '見せない',
  );
  setCard(c => {
    c.mAsk = true;
    c.mDef = yes === true;
    c.ms = yes ? [...c.m] : [];
  });
}
const seasonSel = (cur, extra = []) =>
  h(
    'select',
    { 'aria-label': 'シーズン' },
    [...extra, ...D.seasons.map(x => [x.id, x.label])].map(([v, l]) =>
      h('option', { value: v, selected: v === cur }, l),
    ),
  );

/** 縦のリストから1つ選ぶか、「自分の言葉で書く」。rows：[値, 文字]、sel：選んである値（null＝自分の言葉）。書く欄は、タップしたときだけキーボードが出る */
function pickOrWrite(label, rows, sel, value, max, msg) {
  const i = h('input', {
      type: 'text',
      id: 'cdOwn',
      autocomplete: 'off',
      enterkeyhint: 'done',
      value,
      on: { input: () => paint() },
    }),
    count = h('span', { class: 'cd-count', 'data-noi18n': '' });
  const write = h(
    'div',
    { class: 'cd-own' },
    h('label', { for: 'cdOwn' }, '自分の言葉で', count),
    i,
    h('p', { class: 'cd-hint' }, '住所・学校・勤め先・連絡先は書かないでください'),
  );
  const list = [...rows, [null, '自分の言葉で書く']].map(([v, t]) => [
    v,
    h(
      'button',
      {
        type: 'button',
        class: 'cd-num cd-num-t',
        on: {
          click: () => {
            sel = v;
            msg.textContent = '';
            paint();
            if (v === null) write.scrollIntoView({ block: 'center' });
          },
        },
      },
      t,
    ),
  ]);
  const paint = () => {
    list.forEach(([v, b]) => b.setAttribute('aria-pressed', String(v === sel)));
    write.hidden = sel !== null;
    count.textContent = `${[...i.value.trim()].length}/${max}`;
  };
  paint();
  return {
    els: [
      h(
        'div',
        { class: 'cd-nums cd-nums-all', role: 'group', 'aria-label': label },
        list.map(x => x[1]),
      ),
      write,
    ],
    picked: () => sel,
    text: () => i.value,
  };
}
function editor(k, done) {
  const c = S.card,
    msg = msgEl(),
    box = k === 'm' ? null : showBox(k);
  const save = fn => () => {
    try {
      fn();
    } catch (e) {
      msg.textContent = e.message;
    }
  };
  const commit = fn => {
    setCard(x => {
      fn(x);
      if (box) x.show[k] = box.on();
    });
    done();
  };
  if (k === 'first') {
    const cur = c.first ? byDay.get(c.first)?.s : c.first === PRE ? 'pre' : '',
      sea = seasonSel(cur || '', [
        ['', '時期を選ぶ'],
        ['pre', '2020年以前から'],
      ]),
      list = h('select', { 'aria-label': '試合' });
    const fill = () => {
      const l = D.matches.filter(m => m.s === sea.value && played(m));
      list.hidden = !l.length;
      list.replaceChildren(
        ...l.map(m =>
          h(
            'option',
            { value: String(m.day), selected: m.day === c.first },
            `${jpDate(m.day)} ${m.opp}戦（${m.ha === 'H' ? 'ホーム' : 'アウェイ'}）`,
          ),
        ),
      );
    };
    sea.addEventListener('change', fill);
    fill();
    return [
      h('p', { class: 'cd-hint' }, 'だいたいで大丈夫。いちばん近い試合を選んでください'),
      sea,
      list,
      box.el,
      msg,
      saveRow(
        save(() => {
          const day = !sea.value ? null : sea.value === 'pre' ? PRE : Number(list.value);
          const moved = day !== c.first;
          commit(x => {
            x.first = day;
          });
          if (day && moved) went([day]); // 変えずに保存したときは、行った試合に足さない
        }),
        c.first !== null &&
          btn('消す', () =>
            commit(x => {
              x.first = null;
            }),
          ),
      ),
    ];
  }
  if (k === 'style') {
    const own = typeof c.style === 'string',
      w = pickOrWrite(
        ITEMS[k],
        [[0, 'まだ決めていない'], ...O.styles.filter(o => !o.off || o.id === c.style).map(o => [o.id, o.name])],
        own ? null : c.style,
        own ? c.style : '',
        STYLE_MAX,
        msg,
      );
    return [
      ...w.els,
      box.el,
      msg,
      saveRow(
        save(() => {
          if (w.picked() !== null) {
            commit(x => {
              x.style = w.picked();
            });
            return;
          }
          const r = checkStyle(w.text());
          if (!r.ok) throw new Error(r.error);
          commit(x => {
            x.style = O.styles.find(o => !o.off && o.name === r.value)?.id || r.value || 0;
          }); // 一覧と同じ言葉なら、一覧から選んだのと同じに
        }),
      ),
    ];
  }
  if (k === 'bio') {
    const own = !!c.bio && !O.bios.includes(c.bio),
      w = pickOrWrite(
        ITEMS[k],
        [['', 'まだ決めていない'], ...O.bios.map(b => [b, b])],
        own ? null : c.bio,
        own ? c.bio : '',
        BIO_MAX,
        msg,
      );
    return [
      ...w.els,
      box.el,
      msg,
      saveRow(
        save(() => {
          const r = checkBio(w.picked() ?? w.text());
          if (!r.ok) throw new Error(r.error);
          commit(x => {
            x.bio = r.value;
          });
        }),
      ),
    ];
  }
  if (k === 'hp') {
    const n = h('input', {
        type: 'text',
        inputmode: 'numeric',
        autocomplete: 'off',
        value: c.hp ? String(c.hp.no) : '',
        id: 'cdHpNo',
      }),
      b = h('input', {
        type: 'text',
        autocomplete: 'off',
        autocapitalize: 'characters',
        value: c.hp?.back || '',
        id: 'cdHpBack',
      });
    return [
      h(
        'p',
        { class: 'cd-hint' },
        `クラブのひなたプレーヤーで自分の背番号がある人は、${D.seasonLabel}の番号を入れると、カードが自分の背番号のシャツになります`,
      ),
      h('label', { for: 'cdHpNo' }, '背番号（1〜999）'),
      n,
      h('label', { for: 'cdHpBack' }, '背ネーム（ローマ字の大文字・なくてもOK）'),
      b,
      box.el,
      msg,
      saveRow(
        save(() => {
          if (!n.value.trim() && !b.value.trim()) {
            commit(x => {
              x.hp = null;
            });
            return;
          }
          const r = checkHinata(n.value, b.value, PLAYERS);
          if (!r.ok) throw new Error(r.error);
          commit(x => {
            x.hp = { ...r.value, s: D.season };
            x.hpAsk = D.season;
          });
        }),
        c.hp &&
          btn('消す', () =>
            commit(x => {
              x.hp = null;
            }),
          ),
      ),
    ];
  }
  return picker(done);
}
/** 行った試合：シーズンごとにまとめて選び、行っていない試合だけ外す */
function picker(done) {
  const now = todayNo(),
    sea = seasonSel(D.seasons[0].id),
    list = h('ul', { class: 'cd-ms' }),
    sum = h('p', { class: 'cd-hint' });
  const rows = () => D.matches.filter(m => m.s === sea.value && m.day <= now).reverse();
  // まとめて選ぶボタン：全部選ばれているときは「外す」に変わり、もう一度押すと解除できる
  const of = ha =>
      rows()
        .filter(x => x.ha === ha)
        .map(x => x.day),
    full = ha => {
      const l = of(ha),
        m = new Set(S.card.m);
      return l.length > 0 && l.every(d => m.has(d));
    };
  const drop = days =>
    setCard(c => {
      const x = new Set(days);
      c.m = c.m.filter(d => !x.has(d));
      c.ms = c.ms.filter(d => !x.has(d));
    });
  const all = ha =>
      btn('', async () => {
        if (full(ha)) drop(of(ha));
        else await went(of(ha));
        paint();
      }),
    home = all('H'),
    away = all('A');
  const eyes = btn('', () => {
    setCard(c => {
      const on = !c.ms.length;
      c.ms = on ? [...c.m] : [];
      c.mDef = on;
    });
    paint();
  });
  const paint = () => {
    home.textContent = full('H') ? 'ホームを外す' : 'ホームは全部';
    away.textContent = full('A') ? 'アウェイを外す' : 'アウェイは全部';
    home.disabled = !of('H').length;
    away.disabled = !of('A').length;
    eyes.hidden = !S.card.m.length;
    eyes.textContent = S.card.ms.length ? '全部「見せない」にする' : '全部「見せる」にする';
    const m = new Set(S.card.m),
      ms = new Set(S.card.ms);
    sum.textContent = `行った試合：${m.size}試合`;
    list.replaceChildren(
      ...rows().map(x => {
        const on = m.has(x.day);
        return h(
          'li',
          {},
          h(
            'label',
            { class: 'cd-check' },
            h('input', {
              type: 'checkbox',
              checked: on,
              on: {
                change: async e => {
                  if (e.target.checked) await went([x.day]);
                  else drop([x.day]);
                  paint();
                },
              },
            }),
            matchLine(x.day),
          ),
          on &&
            h(
              'button',
              {
                type: 'button',
                class: 'cd-eye',
                'aria-pressed': String(ms.has(x.day)),
                on: {
                  click: () => {
                    setCard(c => {
                      c.ms = ms.has(x.day) ? c.ms.filter(d => d !== x.day) : [...c.ms, x.day].sort((a, b) => a - b);
                    });
                    paint();
                  },
                },
              },
              ms.has(x.day) ? '見せる' : '見せない',
            ),
        );
      }),
    );
  };
  sea.addEventListener('change', paint);
  paint();
  return [
    sea,
    h('div', { class: 'cd-row' }, home, away),
    h('p', { class: 'cd-hint' }, '行っていない試合だけ、印を外してください'),
    h('p', { class: 'cd-hint' }, '「見せる」にすると、いつどこにいたかが相手に伝わります'),
    list,
    sum,
    h('div', { class: 'cd-row' }, eyes),
    saveRow(done),
  ];
}
const edit = k => dialog(ITEMS[k], close => editor(k, close), { back: false });

// 新しいシーズンに1回だけ、ひなたプレーヤーの番号を確かめる
function seasonBox() {
  const c = S.card;
  if (!c.hp || c.hp.s >= D.season || c.hpAsk === D.season) return null;
  return panel(
    `${D.seasonLabel}も同じ番号ですか？`,
    h('p', { class: 'cd-p' }, `背番号${c.hp.no}`),
    h(
      'div',
      { class: 'cd-row' },
      main('同じ番号', () => {
        setCard(x => {
          x.hp.s = D.season;
          x.hpAsk = D.season;
        });
        render();
      }),
      btn('番号を変える', () => {
        setCard(x => {
          x.hpAsk = D.season;
        });
        edit('hp');
      }),
      btn('今季はなし', () => {
        setCard(x => {
          x.hp = null;
          x.hpAsk = D.season;
        });
        render();
      }),
    ),
  );
}
function todayBox() {
  const m = byDay.get(todayNo());
  if (!m || S.card.m.includes(m.day)) return null;
  return panel(
    '今日は試合の日！',
    h('p', { class: 'cd-p' }, `${m.opp}戦（${m.ha === 'H' ? 'ホーム' : 'アウェイ'}）`),
    h(
      'div',
      { class: 'cd-row' },
      main('今日の試合に行った', async () => {
        await went([m.day]);
        render();
      }),
    ),
  );
}

// ---- 交換 ----
async function startExchange() {
  if (S.stopped) {
    go('home');
    return;
  }
  if (!S.card.warned) {
    if (view !== 'show') {
      go('show', true);
      return;
    }
    const yes = await ask(
      'QRを出す前に',
      '渡したカードは相手の手元に残り、取り消せません。見せる項目を確かめましたか？',
      'QRを出す',
      '確かめる',
    );
    if (yes !== true) return;
    setCard(c => {
      c.warned = true;
    });
  }
  if (view === 'home' && flip.isConnected) await turnOut(flip);
  go('qr');
}
function showView() {
  const c = S.card,
    preview = h('div', {});
  const paint = () => preview.replaceChildren(ownEl());
  paint();
  const rows = SHOW.filter(k => filled[k](c)).map(k =>
    h(
      'li',
      {},
      h(
        'label',
        { class: 'cd-check' },
        h('input', {
          type: 'checkbox',
          checked: c.show[k] === true,
          on: {
            change: e => {
              setCard(x => {
                x.show[k] = e.target.checked;
              });
              paint();
            },
          },
        }),
        h('span', {}, ITEMS[k]),
      ),
    ),
  );
  return [
    panel(
      '見せる項目',
      h('p', { class: 'cd-hint' }, '名前は、いつも相手に渡ります'),
      rows.length > 0 && h('ul', { class: 'cd-ms' }, rows),
      c.m.length > 0 &&
        h(
          'div',
          { class: 'cd-row' },
          btn('試合ごとに選ぶ', () => edit('m')),
        ),
      arg ? h('div', { class: 'cd-row' }, main('QRを出す', startExchange)) : saveRow(() => go(stack.at(-2) || 'home')),
    ),
    h('p', { class: 'cd-lab' }, '相手に渡るカード'),
    preview,
    h('p', { class: 'cd-links' }, safety()),
  ];
}
const qrEl = q =>
  s(
    'svg',
    {
      viewBox: `0 0 ${q.n + 8} ${q.n + 8}`,
      class: 'cd-qr',
      role: 'img',
      'aria-label': 'QRコード',
      'shape-rendering': 'crispEdges',
    },
    s('rect', { width: q.n + 8, height: q.n + 8, fill: '#FFFFFF' }),
    s('path', { d: q.d, fill: '#000000' }),
  );
let qrTimer = 0,
  hideQr = null;
// スクショはページからは止められない。ほかのアプリに切りかえた・画面を閉じたときに、出しっぱなしのQRを隠す
document.addEventListener('visibilitychange', () => {
  if (document.hidden && view === 'qr') hideQr?.();
});
const backEl = toFront => {
  const box = h('div', { class: 'cdc-qr' });
  return {
    box,
    el: h(
      'article',
      { class: 'cdc cdc-back' },
      h(
        'div',
        { class: 'cdc-b' },
        h(
          'div',
          { class: 'cdc-back-h' },
          btn('もどる', toFront, 'cd-bk'),
          h('p', { class: 'cdc-k' }, 'テゲサポカード'),
        ),
        h('p', { class: 'cd-lab' }, '相手のスマホのカメラで読んでもらってください'),
        box,
        h('p', { class: 'cd-p' }, '会った人にだけ見せてください。このQRはSNSに載せないでください'),
        h('p', { class: 'cd-hint' }, 'SNSには「画像でポスト」のカードをどうぞ'),
        h('p', { class: 'cdc-tap' }, 'タップすると表にもどります'),
      ),
    ),
  };
};
/** カードの裏：交換用のQR。どこかを押すと表にもどる */
function qrSide() {
  if (backSide && flip.firstChild === backSide) return flip;
  const at = Date.now(),
    toFront = async () => {
      await turnOut(flip);
      if (view === 'qr') go('home');
    },
    { el, box } = backEl(toFront);
  backSide = el;
  el.addEventListener('click', e => {
    if (!e.target.closest('button')) toFront();
  });
  const cover = t => {
    clearTimeout(qrTimer);
    hideQr = null;
    box.replaceChildren(
      h('p', { class: 'cd-p' }, t),
      main('もう一度QRを出す', () => {
        backSide = null;
        flip.replaceChildren();
        go('qr');
      }),
    );
  };
  hideQr = () => {
    if (backSide === el) cover('画面を離れたので、QRを隠しました');
  };
  const expire = () => {
    if (backSide !== el) return;
    if (Date.now() - at < QR_MINUTES * 60000) {
      qrTimer = setTimeout(expire, 5000);
      return;
    }
    cover('QRの期限が切れました');
  };
  encodeQr(S.card, at).then(x => {
    if (hideQr) box.append(qrEl(makeQr(qrcode, PAGE + '#X', x)));
  });
  clearTimeout(qrTimer);
  qrTimer = setTimeout(expire, 5000);
  const key = document.activeElement?.classList.contains('cdc-tap');
  face(el, frontCard());
  turnIn(flip);
  if (key) el.querySelector('.cd-bk').focus({ preventScroll: true }); // キーボードで開いた人が、続けて「もどる」を押せるように
  return flip;
}
/** いま見せる面。まわりの表示は、表でも裏でも同じ */
const sideEl = () => (view === 'qr' ? qrSide() : homeEl());
const commonEl = f =>
  f.common?.length &&
  h(
    'div',
    { class: 'cd-common' },
    h('h3', {}, `一緒だった試合：${f.common.length}試合`),
    h(
      'ul',
      {},
      f.common.map(d => h('li', {}, matchLine(d))),
    ),
  );
const pairEl = f =>
  f.sameOshi &&
  h(
    'div',
    { class: 'cd-pair' },
    h('h3', {}, 'おそろい'),
    h('ul', { class: 'cdc-chips' }, h('li', {}, model(f).oshi?.name || '')),
  );
const friendEl = (f, o) => liveEl(model(f, { stats: f.stats, title: f.title }), o);
let dec = { p: null, r: null, who: null };
function scanView() {
  if (dec.p !== S.scan.p) {
    // 署名と中身を確かめてから出す
    const p = S.scan.p;
    decodeQr(p, PLAYERS).then(async r => {
      dec = { p, r, who: r.ok ? await friendOf(r.pub) : null };
      render();
    });
    return [h('p', { class: 'cd-p' }, 'カードを確かめています…')];
  }
  const { r } = dec,
    end = () => {
      change(x => {
        x.scan = null;
      });
      go('home');
    };
  const stop = (title, t) => [bar(end), panel(title, h('p', { class: 'cd-p' }, t))];
  if (r.why === 'old')
    return stop(
      'このQRは、もう使えません',
      'QRは、会って交換するものだけになりました。会ったときに、相手のカードのQRを読んでください',
    );
  if (!r.ok)
    return r.why === 'new'
      ? stop('ページが新しくなっています', '一度閉じて、もう一度QRを読んでください')
      : stop(
          'このQRは使えません',
          r.why === 'bad'
            ? 'カードに使えない文字や言葉が入っています'
            : 'QRが途中で切れているか、本物のカードではありません',
        );
  if (!qrAlive(r.at, S.scan.at))
    return stop('このQRは期限が切れています', '相手に、もう一度QRを出してもらってください');
  if (isMine(r.pub)) return stop('これはあなたのカードです', '友達のQRを読んでください');
  if (S.stopped) return stop('このカードは、いま使えません', '「テゲスタ！への連絡」からご連絡ください');
  const mine = S.card ? publicView(S.card) : null,
    at = S.scan.at,
    make = before => makeFriend(r.view, mine, D.matches, at, { before, rid: dec.who.rid }),
    m = msgEl();
  const ok = main('友達に登録', () =>
    busy(ok, m, async () => {
      const who = await friendOf(r.pub),
        { before } = who;
      if (!before && S.order.length >= FRIEND_MAX) throw new Error(`交換したカードは${FRIEND_MAX}枚までです`);
      const x0 = before ? false : await isStopped(who.rid);
      if (x0) throw new Error('このカードは、いま登録できません');
      const fk = setFriend(who, r.pub, make, x0 === false),
        f = S.friends[fk];
      change(x => {
        x.scan = null;
      });
      if (f.sameOshi) await pairStage(f);
      if (f.common)
        await stage(
          next => [h('div', { class: 'cd-st-box' }, commonEl(f), pairEl(f), main('次へ', next))],
          'cd-st-plain',
        );
      go('next');
    }),
  );
  return [
    bar(end),
    h('p', { class: 'cd-lab' }, '届いたカード'),
    friendEl(make(null), { enter: true }),
    panel(
      '',
      h('p', { class: 'cd-p' }, 'この内容は、相手が自分で書いたものです'),
      h('div', { class: 'cd-row' }, ok),
      m,
      h('p', { class: 'cd-links' }, safety()),
    ),
  ];
}
// 推しが同じ：シャツがぶつかって背番号が飛び散る → 並べて写真を撮る画面（名前・自己紹介・QR は出さない）
async function pairStage(f) {
  const o = model(f).oshi,
    box = o.no === 0,
    nos = box ? D.players.filter(p => !p.off).map(p => p.no) : [o.no];
  await stage(
    (next, move) => {
      const t = h(
          'div',
          { class: 'cd-st-w' },
          h('p', { class: 'cd-st-t' }, box ? '全員、推し！' : '推し、おんなじ！'),
          !box && h('p', { class: 'cd-st-n' }, o.name),
        ),
        b = btn('次へ', next);
      if (!move) return [t, b];
      const l = h('div', { class: 'cd-st-l' }, shirt(o)),
        rr = h('div', { class: 'cd-st-r' }, shirt(o)),
        bits = Array.from({ length: 18 }, (_, i) =>
          h('span', { class: 'cd-st-bit', 'aria-hidden': 'true' }, String(nos[i % nos.length])),
        );
      const pink = h('div', { class: 'cd-st-bg' });
      t.classList.add('cd-off');
      b.classList.add('cd-off');
      (async () => {
        const w = innerWidth;
        await Promise.all([
          move.play(
            l,
            [{ transform: `translateX(-${w}px) rotate(-20deg)` }, { transform: 'none' }],
            520,
            'cubic-bezier(.6,0,.9,.6)',
          ),
          move.play(
            rr,
            [{ transform: `translateX(${w}px) rotate(20deg)` }, { transform: 'none' }],
            520,
            'cubic-bezier(.6,0,.9,.6)',
          ),
        ]);
        l.remove();
        rr.remove();
        pink.classList.add('on');
        t.classList.remove('cd-off');
        bits.forEach((e, i) => {
          const a = (i / bits.length) * 6.283,
            d = 160 + (i % 3) * 90;
          e.classList.add('on');
          move
            .play(
              e,
              [
                { transform: 'translate(-50%,-50%) scale(.4)', opacity: 1 },
                {
                  transform: `translate(calc(-50% + ${Math.cos(a) * d}px), calc(-50% + ${Math.sin(a) * d * 1.3}px)) scale(1.3) rotate(${((i % 5) - 2) * 40}deg)`,
                  opacity: 0,
                },
              ],
              1300,
              'cubic-bezier(.1,.7,.4,1)',
            )
            .then(() => e.remove());
        });
        move.play(
          t,
          [{ transform: 'scale(.5)' }, { transform: 'scale(1.12)' }, { transform: 'none' }],
          420,
          'ease-out',
        );
        await move.wait(1400);
        b.classList.remove('cd-off');
      })();
      return [pink, ...bits, l, rr, t, b];
    },
    move => (move ? 'cd-st-white' : 'cd-st-pinkbg'),
  );
  await stage(next => {
    const pic = h('div', { class: 'cd-ph' }),
      tell = h('p', { class: 'cd-ph-t' }, 'スマホを並べて写真を撮ろう'),
      side = v => {
        pic.className = 'cd-ph' + (v ? ` cd-ph-${v}` : '');
        pic.replaceChildren(shirt(o, '', v === 'l' ? '0 5 50 92' : v === 'r' ? '50 5 50 92' : '0 5 100 92'));
        tell.hidden = !!v;
        bs.forEach(([k, e]) => e.setAttribute('aria-pressed', String(k === v)));
      };
    const bs = [
      ['l', '左用'],
      ['r', '右用'],
    ].map(([k, n]) => {
      const e = btn(n, () => side(e.getAttribute('aria-pressed') === 'true' ? '' : k), 'cd-ghost', {
        'aria-pressed': 'false',
      });
      return [k, e];
    });
    side('');
    return [
      pic,
      tell,
      h(
        'div',
        { class: 'cd-row cd-ph-b' },
        bs.map(x => x[1]),
        btn('次へ', next, 'cd-ghost'),
      ),
    ];
  }, 'cd-st-photo');
}
const nextView = () => [
  panel(
    '友達に登録しました！',
    h('p', { class: 'cd-p cd-big' }, '次はあなたのQRを見せてください'),
    !S.card && h('p', { class: 'cd-p' }, '名前と推しだけで、すぐにカードができます。'),
    h(
      'div',
      { class: 'cd-row' },
      main(S.card ? '自分のQRを出す' : '自分のカードを作る', () => (S.card ? startExchange() : go('guest'))),
    ),
  ),
];

// ---- 交換したカード ----
function friendDialog(fk) {
  const f = S.friends[fk];
  if (!f) return;
  dialog('交換したカード', close => {
    const memo = h('textarea', { rows: 3, maxLength: 200, id: 'cdMemo', 'data-noi18n': '' }, f.memo || '');
    let t = 0;
    const put = () => {
      clearTimeout(t);
      if ((S.friends[fk]?.memo ?? '') !== memo.value && S.friends[fk]) setMemo(fk, memo.value);
    };
    memo.addEventListener('input', () => {
      clearTimeout(t);
      t = setTimeout(put, 600);
    });
    memo.addEventListener('blur', put);
    return [
      friendEl(f, { enter: true }),
      commonEl(f),
      pairEl(f),
      h('p', { class: 'cd-hint' }, `交換した日：${jpDate(f.day)}`),
      f.game && byDay.get(f.game) && h('p', { class: 'cd-hint' }, 'その日の試合：', matchLine(f.game)),
      h('label', { class: 'cd-lab', for: 'cdMemo' }, '自分用メモ（相手には渡りません）'),
      memo,
      h('p', { class: 'cd-hint' }, '人を傷つけることは書かないでください'),
      f.rid && h('p', { class: 'cd-hint' }, '報告番号：', h('span', { 'data-noi18n': '' }, f.rid)),
      // 番号は URL に載せず、このタブの中だけで連絡フォームへ渡す（受け取るのは src/scripts/contactform.js）
      f.rid &&
        h(
          'p',
          { class: 'cd-links' },
          h(
            'a',
            {
              class: 'cd-link',
              href: root.dataset.contact,
              on: {
                click: () => {
                  try {
                    sessionStorage.setItem('tg:report', f.rid);
                  } catch {
                    /* 渡せないときは、番号を見て書いてもらう */
                  }
                },
              },
            },
            'このカードについて連絡する',
          ),
        ),
      h(
        'div',
        { class: 'cd-row' },
        btn('このカードを消す', async () => {
          put();
          const y = await ask(
            '交換したカードを消しますか？',
            '元に戻せません。相手には伝わりません。',
            '消す',
            '消さない',
          );
          if (y) {
            dropFriend(fk);
            close();
          }
        }),
      ),
    ];
  });
}
let find = '';
function friendsBox() {
  if (!S.order.length)
    return view === 'friends'
      ? panel('交換したカード', h('p', { class: 'cd-p' }, 'まだありません。交換すると、ここに並びます。'))
      : null;
  const box = h('div', { class: 'cd-panel' });
  const row = k => {
    const f = S.friends[k],
      m = model(f, { stats: f.stats, title: f.title });
    return h(
      'li',
      {},
      h(
        'button',
        { type: 'button', on: { click: () => friendDialog(k) } },
        f.hp ? shirt({ ...f.hp, hp: true }) : shirt(m.oshi || { no: null }),
        h('span', { class: 'cd-fn', 'data-noi18n': '' }, f.name),
        h('span', { class: 'cd-fd' }, jpDate(f.day)),
      ),
    );
  };
  const paint = () => {
    const hit = S.order.filter(
      k => S.friends[k] && norm(S.friends[k].name + ' ' + (S.friends[k].memo || '')).includes(norm(find)),
    );
    box.replaceChildren(h('ul', { class: 'cd-friends' }, hit.map(row)));
  };
  paint();
  return panel(
    '交換したカード',
    S.order.length > 7 &&
      h('input', {
        type: 'search',
        placeholder: '名前・メモで検索',
        'aria-label': '名前・メモで検索',
        value: find,
        on: {
          input: e => {
            find = e.target.value;
            paint();
          },
        },
      }),
    box,
  );
}

// ---- 画像でポスト ----
async function post(b, m) {
  await busy(b, m, async () => {
    const text = `テゲサポカードを作りました！\n${D.hashtags}`,
      url = D.postUrl;
    let file;
    try {
      file = await cardImage(myModel(), root.dataset.logo);
    } catch {
      throw new Error('画像を作れませんでした');
    }
    if (touch && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], text: url ? `${text}\n${url}` : text });
        return;
      } catch (e) {
        if (e.name === 'AbortError') return;
      }
    }
    const a = h('a', { href: URL.createObjectURL(file), download: file.name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    m.classList.add('ok');
    m.replaceChildren(
      h('span', {}, '画像を保存しました。投稿画面で添付してください。'),
      ' ',
      h(
        'a',
        {
          class: 'cd-link',
          href: 'https://twitter.com/intent/tweet?' + new URLSearchParams({ text, ...(url ? { url } : {}) }),
          target: '_blank',
          rel: 'noopener noreferrer',
        },
        'Xを開く',
      ),
    );
  });
}
function postDialog() {
  dialog('画像でポスト', () => {
    const m = msgEl(),
      b = main('画像を作る', () => post(b, m));
    return [
      cardEl(myModel()),
      h('p', { class: 'cd-hint' }, '画像にQRは入りません。交換は、会ったときに'),
      h('div', { class: 'cd-row' }, b),
      m,
      h('p', { class: 'cd-links' }, safety()),
    ];
  });
}

// ---- 設定 ----
let moveT = 0;
function moveDialog() {
  dialog('別のスマホに移す', () => {
    const m = msgEl(),
      box = h('div', { class: 'cd-center' });
    const b = main('QRを作る', () =>
      busy(b, m, async () => {
        const { code } = await api('move-new');
        box.replaceChildren(qrEl(makeQr(qrcode, PAGE + '#M' + code, '')));
        b.textContent = '作り直す';
        m.classList.add('ok');
        m.textContent =
          '新しいスマホのカメラで読んでください。使えるのは10分以内に1回だけです。作り直すと、前のQRは使えなくなります';
        clearTimeout(moveT);
        moveT = setTimeout(() => {
          box.replaceChildren(h('p', { class: 'cd-p' }, 'QRの期限が切れました'));
        }, 10 * 60000);
      }),
    );
    return [
      h('p', { class: 'cd-secret' }, '人に見せない'),
      h('p', { class: 'cd-p' }, 'このQRを見た人は、あなたのカードを開けます。誰にも見せないでください'),
      h(
        'p',
        { class: 'cd-hint' },
        'いつもは、新しいスマホで「前に作ったカードを顔認証で開く」を押すだけで戻ります。それで開けないときの予備です',
      ),
      box,
      h('div', { class: 'cd-row' }, b),
      m,
    ];
  });
}
function wipeDialog() {
  dialog('カードを全部消す', close => {
    const how = () =>
      h('p', { class: 'cd-links' }, link('スマホに残る顔認証の消し方', root.dataset.safety + '#delete'));
    const box = h('div', { class: 'cd-wipe' }),
      m = msgEl(),
      b = main('全部消す', () =>
        busy(b, m, async () => {
          const keyed = S.keyed;
          await wipeAll();
          if (!keyed) {
            close();
            go('home');
            return;
          }
          box.replaceChildren(
            h('p', { class: 'cd-p cd-big', role: 'status' }, 'カードを消しました'),
            h(
              'p',
              { class: 'cd-p' },
              'スマホには、顔認証用の鍵（パスキー）が残っています。いらなければ、ご自分で消してください。',
            ),
            how(),
            h(
              'div',
              { class: 'cd-row' },
              main('カードの画面へ', () => {
                close();
                go('home');
              }),
            ),
          );
        }),
      );
    if (S.keyed && !S.token) return [h('p', { class: 'cd-p' }, '先に、顔認証でカードを開いてください。'), backBtn()];
    box.append(
      ...[
        h(
          'p',
          { class: 'cd-p' },
          '元に戻せません。相手に渡したカードは残ります。自分のカード・交換したカード・メモが、このスマホとサーバーから消えます。',
        ),
        S.keyed && how(),
        h('div', { class: 'cd-row' }, b),
        m,
      ].filter(Boolean),
    );
    return [box];
  });
}
function closeDialog() {
  dialog('このスマホから閉じる', close => {
    const m = msgEl(),
      b = main('このスマホから閉じる', () =>
        busy(b, m, async () => {
          if (pending()) {
            await sync();
            if (pending() && b.dataset.sure !== '1') {
              b.dataset.sure = '1';
              throw new Error('まだ保存できていないものがあります。もう一度押すと、その分は消えます');
            }
          }
          await closeHere();
          close();
          go('home');
        }),
      );
    return [
      h('p', { class: 'cd-p' }, 'このスマホからカードの中身を消します。保存したカードは残り、顔認証でまた開けます。'),
      h('div', { class: 'cd-row' }, b),
      m,
    ];
  });
}
function othersDialog() {
  dialog('ほかのスマホを全部閉じる', close => {
    const m = msgEl(),
      k = h('input', { type: 'checkbox' }),
      b = main('全部閉じる', () =>
        busy(b, m, async () => {
          await closeOthers(k.checked);
          m.classList.add('ok');
          m.textContent = '閉じました';
          b.remove();
        }),
      );
    return [
      h(
        'p',
        { class: 'cd-p' },
        'ほかのスマホで開いているカードを、全部閉じます。そのスマホの中身は、次に電波が届いて、このページを開いたときに消えます。',
      ),
      h('label', { class: 'cd-check' }, k, h('span', {}, 'ほかの顔認証も外す')),
      h(
        'p',
        { class: 'cd-hint' },
        '外すと、このスマホで使っている顔認証のほかでは開けなくなります。iCloudなどで同じ顔認証が入っている端末では、開けます',
      ),
      h('div', { class: 'cd-row' }, b),
      m,
    ];
  });
}
// 1行に1つずつ並べる：項目の名前と、いまの中身
const rowsEl = l =>
  h(
    'ul',
    { class: 'cd-rows' },
    l
      .filter(Boolean)
      .map(([t, fn, v, own]) =>
        h(
          'li',
          {},
          h(
            'button',
            { type: 'button', on: { click: fn } },
            h('span', { class: 'cd-rows-t' }, t),
            v !== undefined &&
              h(
                'span',
                { class: 'cd-rows-v' + (v ? '' : ' cd-rows-0'), 'data-noi18n': own && v ? '' : false },
                v || 'まだ',
              ),
          ),
        ),
      ),
  );
// 直す画面は「もどる」ではなく、いつも「保存する」で終わる（中身は、項目ごとに「保存する」を押したときに保存してある）
let fixFrom = null,
  saved = false;
const fixOf = c => JSON.stringify([c.name, c.oshi, c.first, c.m, c.ms, c.style, c.bio, c.hp, SHOW.map(k => c.show[k])]),
  fixed = () => fixFrom !== null && fixFrom !== fixOf(S.card);
function fixView() {
  const c = S.card,
    now = {
      first: c.first === null ? '' : c.first === PRE ? '2020年以前から' : jpDate(c.first),
      m: c.m.length ? `${c.m.length}試合` : '',
      style: styleName(c.style),
      bio: c.bio,
      hp: c.hp ? `背番号${c.hp.no}` : '',
    };
  fixFrom ??= fixOf(c);
  return [
    panel(
      'プロフィールを直す',
      rowsEl([
        ['名前・推し', () => go('edit'), c.name, true],
        ...EXTRA.map(k => [
          ITEMS[k],
          () => edit(k),
          now[k],
          k === 'bio' || (k === 'style' && typeof c.style === 'string'),
        ]),
      ]),
      saveRow(() => {
        saved = fixed();
        fixFrom = null;
        go('home');
      }),
    ),
    panel(
      '相手に渡す前に',
      rowsEl([
        ['見せる項目', () => go('show')],
        ['設定', () => go('settings')],
      ]),
    ),
  ];
}
function settingsView() {
  const m = msgEl(),
    addPass = async () => {
      m.textContent = '';
      m.classList.remove('ok');
      try {
        await addKey();
        m.classList.add('ok');
        m.textContent = '足しました';
      } catch (e) {
        m.textContent = e.message;
      }
    };
  return [
    panel(
      '設定',
      rowsEl([
        S.token && ['別のスマホに移す', moveDialog],
        S.token && ['このスマホの顔認証を足す', addPass],
        S.token && ['このスマホから閉じる', closeDialog],
        S.token && ['ほかのスマホを全部閉じる', othersDialog],
        ['カードを全部消す', wipeDialog],
      ]),
      m,
      h('p', { class: 'cd-links' }, link('困ったときは', root.dataset.contact)),
    ),
  ];
}
// 開いた画面：カードとボタン2つだけ。交換用のQRは、カードのタップで出す。知らせることがあるときだけ、カードのすぐ下に出す
function home() {
  const card = sideEl(),
    small = (t, fn) => h('button', { type: 'button', class: 'cd-link cd-linkb', on: { click: fn } }, t);
  if (S.stopped)
    return [
      card,
      panel(
        'このカードは、いま使えません',
        h('p', { class: 'cd-p' }, '「テゲスタ！への連絡」からご連絡ください'),
        h('p', { class: 'cd-links' }, link('困ったときは', root.dataset.contact)),
      ),
      h(
        'p',
        { class: 'cd-links' },
        small('設定', () => go('settings')),
      ),
    ];
  const done = saved && h('p', { class: 'cd-msg ok cd-saved', role: 'status' }, 'プロフィールを直しました');
  saved = false;
  return [
    card,
    done,
    newsBox(),
    unsavedBox(),
    appBox() || saveBox(),
    todayBox(),
    seasonBox(),
    h(
      'div',
      { class: 'cd-big2' },
      btn('プロフィールを直す', () => {
        fixFrom = null;
        go('fix');
      }),
      btn(
        [
          '交換したカード',
          S.order.length > 0 && h('span', { class: 'cd-n', 'data-noi18n': '' }, String(S.order.length)),
        ],
        () => go('friends'),
      ),
    ),
    h(
      'p',
      { class: 'cd-links' },
      small('画像でポスト', postDialog),
      small('設定', () => go('settings')),
      safety(),
    ),
  ];
}
function moveView() {
  const m = msgEl(),
    b = main('自分のカードを開く', () =>
      busy(b, m, async () => {
        await useMove(arg);
        go('moved');
      }),
    );
  return [
    panel(
      '前のスマホから移す',
      h(
        'p',
        { class: 'cd-p' },
        '自分の前のスマホで作ったQRなら、続けてください。人からもらったQRは開かないでください。',
      ),
      S.card && h('p', { class: 'cd-p' }, 'このスマホにあるカードは、移したカードに置きかわります。'),
      h('div', { class: 'cd-row' }, b),
      m,
    ),
  ];
}
function movedView() {
  const m = msgEl(),
    b = main('このスマホの顔認証を足す', () =>
      busy(b, m, async () => {
        await addKey();
        go('home');
      }),
    );
  return [
    panel(
      'カードを移しました',
      h('p', { class: 'cd-p' }, '次からこのスマホの顔認証で開けるように、1回だけお願いします。'),
      h('div', { class: 'cd-row' }, b),
      m,
    ),
  ];
}

function offView() {
  const m = msgEl(),
    b = S.token ? btn('カードを全部消す', wipeDialog) : canPasskey() && backBtn();
  return [
    panel(
      'いまお休みしています',
      h(
        'p',
        { class: 'cd-p' },
        'テゲサポカードは、いまお休みしています。保存したカードは残っています。顔認証で開いて、消すことはできます。',
      ),
      h('div', { class: 'cd-row' }, b),
      m,
    ),
  ];
}

function render() {
  if (document.querySelector('.cd-dlg[open], .cd-stage[open]')) return; // 小さな窓を閉じたら描き直す
  if (view === 'home' && S.scan) view = 'scan';
  if (view === 'scan' && !S.scan) view = 'home';
  if (view === 'qr' && S.stopped) view = 'home';
  if (['home', 'qr', 'show', 'edit', 'fix', 'settings', 'friends'].includes(view) && !S.card) {
    view = 'home';
    stack = ['home'];
  }
  const parts = off
    ? offView()
    : view === 'scan'
      ? [appBox(), ...scanView()]
      : view === 'next'
        ? nextView()
        : view === 'take'
          ? takeView()
          : view === 'move'
            ? moveView()
            : view === 'moved'
              ? movedView()
              : view === 'guest' && !S.card
                ? [maker('guest')]
                : !S.card
                  ? [
                      appBox(),
                      maker('first'),
                      friendsBox(),
                      h('p', { class: 'cd-links' }, safety(), link('困ったときは', root.dataset.contact)),
                    ]
                  : view === 'edit'
                    ? [maker('edit')]
                    : view === 'show'
                      ? showView()
                      : view === 'fix'
                        ? fixView()
                        : view === 'settings'
                          ? settingsView()
                          : view === 'friends'
                            ? [friendsBox()]
                            : home();
  if (
    !off &&
    (view === 'next' ||
      view === 'move' ||
      view === 'moved' ||
      (S.card && ['settings', 'friends'].includes(view)) ||
      (view === 'show' && arg))
  )
    parts.unshift(bar());
  root.replaceChildren(...parts.flat().filter(Boolean));
}

// # より後ろの中身を受け取り、すぐ URL から消す（履歴に残さない）
function takeHash() {
  const x = location.hash.slice(1),
    k = x[0];
  if (!/^[XMD].{15,}/.test(x)) return false;
  history.replaceState(null, '', location.pathname + location.search);
  const body = x.slice(1);
  if (k === 'X') {
    change(s0 => {
      s0.scan = { p: body.slice(0, 6001), at: Date.now() };
    });
    view = 'scan';
  }
  if (k === 'M') {
    view = 'move';
    arg = body;
  }
  if (k === 'D') {
    arg = readHandoff(body);
    view = arg ? 'take' : 'home';
  }
  return true;
}
watch(() => {
  if (
    !['guest', 'edit', 'first', 'move', 'moved', 'take'].includes(view) &&
    !root.contains(document.activeElement?.closest?.('input,textarea,select'))
  )
    render();
});
// やめたもの（グッズ・SNS用QR）の分が残っていたら消す（スマホの中と、つぎの保存でサーバーからも）
const OLD = ['goods', 'give', 'want', 'sameGoods', 'sk', 'ln', 'link', 'sns', 'lk', 'sday'];
const dropOld = () => {
  const old = x => !!x && OLD.some(k => k in x),
    cut = x => {
      for (const k of OLD) delete x[k];
    };
  if (!S.cand && ![S.card, S.draft, ...Object.values(S.friends)].some(old)) return;
  change(s => {
    delete s.cand;
    if (old(s.draft)) cut(s.draft);
    if (old(s.card)) {
      cut(s.card);
      s.dirty = true;
    }
    for (const [k, f] of Object.entries(s.friends))
      if (old(f)) {
        cut(f);
        s.dirtyF = [...new Set([...s.dirtyF, k])];
      }
  });
};
ready().then(() => {
  dropOld();
  takeHash();
  base();
  render();
  refresh();
});
addEventListener('hashchange', () => {
  if (takeHash()) {
    base();
    document.querySelectorAll('.cd-dlg[open]').forEach(d => d.close());
    render();
  }
});
// お休みかどうか。5分以内に聞いていれば、もう聞かない（QRを読むたびにページが開くので）
const setOn = d => {
  off = !d.on;
  if (off) render();
};
if (S.st && S.st.on && Date.now() - S.st.at < 5 * 60000) setOn(S.st);
else
  api('status', {}, { get: true })
    .then(d => {
      change(x => {
        x.st = { on: d.on, at: Date.now() };
      });
      setOn(d);
    })
    .catch(() => {
      /* つながらないときは、そのまま使う */
    });
