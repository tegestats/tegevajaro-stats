// すべてのページで動くスクリプト：メニュー・スクロール位置・誕生日（紙吹雪は当日だけ読み込む）・次の試合の秒読み・
// アコーディオンと目次・吹き出し・選手名のリンク。まとまりごとに { } で分けてあり、対象の部品がないページでは何もしない
import { icon, X_MARK, flatPost, venueMapUrl } from '../lib/util.js';
import { bdayInfo, bdayState, bdayKey, hbdHtml, soonHtml, sameBdayText } from '../lib/bday.js';
import { SITE } from '../config/site.js';
import { nextMatch, splitLeft } from '../lib/nextmatch.js';
import { makeFlipBoard } from '../lib/flipboard.js';
import { clubUrl } from '../config/clubs.js';
import { linkPlayers } from '../lib/playerlinks.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

// 表示は白背景だけ（ダーク表示はなし）
try {
  localStorage.removeItem('theme');
} catch {
  /* 保存できなくても動く */
}

/* ---------- メニューで移ったときのスクロール位置（スマホ・パソコン共通） ----------
   メニューがまだ上に張り付いていない（上にロゴなどが見えている）とき：スクロールはそのまま。メニューは画面の同じ位置に残る。
   メニューが上に張り付いているとき：メニューは上のまま。下は、初めてのページはページの頭から、一度見たページは前に見ていた位置から。 */
const ss = {
  get: k => {
    try {
      return sessionStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k, v) => {
    try {
      v === null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v);
    } catch {
      /* 保存できなくても動く */
    }
  },
};
const posKey = () => 'tg:scroll:' + location.pathname;
const savePos = () => ss.set(posKey(), String(Math.round(scrollY)));
const navTopY = () => {
  const a = document.querySelector('.navtop');
  return a ? Math.round(a.getBoundingClientRect().top + scrollY) : 0;
};
// メニューを押した瞬間の位置を覚える（ページを離れるまでの間に高さが変わって位置がずれても、押したときの位置を使う）
let navClicked = false;
document.querySelectorAll('.site-nav a').forEach(a =>
  a.addEventListener('click', () => {
    navClicked = true;
    savePos();
    ss.set('tg:navfrom', String(Math.round(scrollY)));
    ss.set('tg:navjump', '1');
  }),
);
addEventListener('pagehide', () => {
  if (!navClicked) savePos();
});
addEventListener('pageshow', () => {
  navClicked = false;
});
{
  const nav = performance.getEntriesByType('navigation')[0];
  const fromY = ss.get('tg:navfrom');
  if (ss.get('tg:navjump') && fromY !== null && (!nav || nav.type === 'navigate')) {
    const from = Number(fromY);
    const savedRaw = ss.get(posKey());
    const target = () => {
      const top = navTopY();
      if (from < top) return from; // メニューは画面の同じ位置のまま
      return savedRaw !== null ? Math.max(Number(savedRaw), top) : top; // メニューは上のまま
    };
    const go = () => scrollTo({ top: target(), behavior: 'instant' });
    go();
    requestAnimationFrame(go);
    // 文字や誕生日の表示でページの高さが変わったあとに、もう一度合わせる（その間に自分でスクロールしていたら何もしない）
    let moved = false;
    const mark = () => {
      moved = true;
    };
    addEventListener('touchstart', mark, { once: true, passive: true });
    addEventListener('wheel', mark, { once: true, passive: true });
    addEventListener('keydown', mark, { once: true });
    addEventListener(
      'load',
      () => {
        if (!moved) go();
      },
      { once: true },
    );
  }
  ss.set('tg:navjump', null);
  ss.set('tg:navfrom', null);
  // 位置を合わせ終わったら見せる（上の go のあとに動く）
  requestAnimationFrame(() => document.documentElement.classList.remove('nav-wait'));
}

// スマホの下のメニュー：「メニュー」で全ページの一覧を開く（外側を押す・閉じる・Esc で閉じる）
{
  const sheet = document.getElementById('navSheet'),
    open = document.getElementById('navOpen'),
    close = document.getElementById('navClose');
  if (sheet && open && typeof sheet.showModal === 'function') {
    open.addEventListener('click', () => {
      sheet.showModal();
      open.setAttribute('aria-expanded', 'true');
    });
    close?.addEventListener('click', () => sheet.close());
    // 外側を押したら閉じる。中のリンクを押したときも閉じる（同じページの別の場所〔教えて！の #spot・#site など〕へ移るときは、ページが読み込み直されないため）
    sheet.addEventListener('click', e => {
      if (e.target === sheet || e.target.closest?.('a[href]')) sheet.close();
    });
    sheet.addEventListener('close', () => open.setAttribute('aria-expanded', 'false'));
    addEventListener('pageshow', () => {
      if (sheet.open) sheet.close();
    });
    // 下に引っぱると閉じる（いちばん上まで戻っているときだけ。少しだけ引いて離したら元に戻る）
    let y0 = null,
      dy = 0,
      t0 = 0;
    const reset = () => {
      sheet.classList.remove('dragging');
      sheet.style.transform = '';
    };
    sheet.addEventListener(
      'touchstart',
      e => {
        if (sheet.scrollTop > 0 || e.touches.length > 1) {
          y0 = null;
          return;
        }
        y0 = e.touches[0].clientY;
        dy = 0;
        t0 = Date.now();
      },
      { passive: true },
    );
    sheet.addEventListener(
      'touchmove',
      e => {
        if (y0 === null) return;
        dy = e.touches[0].clientY - y0;
        if (dy <= 0) {
          if (sheet.classList.contains('dragging')) reset();
          y0 = sheet.scrollTop > 0 ? null : y0;
          return;
        }
        e.preventDefault();
        sheet.classList.add('dragging');
        sheet.style.transform = `translateY(${dy}px)`;
      },
      { passive: false },
    );
    const end = () => {
      if (y0 === null) return;
      y0 = null;
      // 速くはらったとき（1ms に 0.5px より速く）は、短い距離でも閉じる
      const fast = dy > 40 && dy / Math.max(1, Date.now() - t0) > 0.5;
      sheet.classList.remove('dragging');
      if (dy > 100 || fast) {
        sheet.style.transform = 'translateY(100%)';
        setTimeout(() => {
          sheet.close();
          sheet.style.transform = '';
        }, 180);
      } else sheet.style.transform = '';
    };
    sheet.addEventListener('touchend', end);
    sheet.addEventListener('touchcancel', end);
    sheet.addEventListener('close', reset);
    // 「知ってると便利」の English：ヘッダーの EN ボタンと同じ切りかえをする
    sheet.querySelector('[data-navlang]')?.addEventListener('click', e => {
      sheet.close();
      document.querySelector('.site-head .lang-btn')?.click();
      // 英語にしたら、次に開いたときは「日本語」と出す（日本語に戻すときはページを読み込み直すので、そのままでよい）
      const l = e.currentTarget.querySelector('.nt-lang');
      if (l) l.textContent = '日本語';
    });
  }
}

// スマホの「メニュー」ボタン（ui2）：押したまま動かすと好きな位置へ。離すと左右の近いほうの端に寄り、その位置を端末に覚える
// 軽く押したとき（ほとんど動かさなかったとき）は、ふつうにメニューを開く
{
  const fab = document.querySelector('.navfab');
  if (fab) {
    const KEY = 'tg:fab',
      M = 14; // M：画面の端からのすき間（px）。p.b：画面の下からの距離（px）
    const root = document.documentElement;
    const put = p => {
      const h = fab.offsetHeight || 48;
      const b = Math.min(Math.max(M, p.b), innerHeight - h - 90); // 上はヘッダーにかからない程度まで
      fab.style.top = '';
      fab.style.left = p.side === 'l' ? `${M}px` : '';
      fab.style.right = p.side === 'l' ? 'auto' : `${M}px`;
      fab.style.bottom = `calc(${b}px + env(safe-area-inset-bottom))`;
      // 右下の決まった場所にいないときは、「すべて閉じる」などのボタンを右下の角に下ろす（重ならないように）
      root.classList.toggle('fab-away', p.side === 'l' || b > 80);
    };
    let pos = null;
    try {
      pos = JSON.parse(localStorage.getItem(KEY) || 'null');
    } catch {
      /* 覚えていなくてもよい */
    }
    if (pos && (pos.side === 'l' || pos.side === 'r') && Number.isFinite(pos.b)) put(pos);
    let st = null,
      dragged = false;
    fab.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      const r = fab.getBoundingClientRect();
      st = { x: e.clientX, y: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top };
      dragged = false;
      fab.setPointerCapture?.(e.pointerId);
    });
    fab.addEventListener('pointermove', e => {
      if (!st) return;
      if (!dragged && Math.hypot(e.clientX - st.x, e.clientY - st.y) < 8) return;
      dragged = true;
      fab.classList.add('dragging');
      fab.style.right = 'auto';
      fab.style.bottom = 'auto';
      fab.style.left = `${Math.min(Math.max(0, e.clientX - st.dx), innerWidth - fab.offsetWidth)}px`;
      fab.style.top = `${Math.min(Math.max(0, e.clientY - st.dy), innerHeight - fab.offsetHeight)}px`;
    });
    const end = () => {
      if (!st) return;
      st = null;
      fab.classList.remove('dragging');
      if (!dragged) return;
      const r = fab.getBoundingClientRect();
      pos = { side: r.left + r.width / 2 < innerWidth / 2 ? 'l' : 'r', b: Math.round(innerHeight - r.bottom) };
      put(pos);
      try {
        localStorage.setItem(KEY, JSON.stringify(pos));
      } catch {
        /* 覚えられなくても動かせる */
      }
    };
    fab.addEventListener('pointerup', end);
    fab.addEventListener('pointercancel', end);
    // 動かしたあとの click ではメニューを開かない
    addEventListener(
      'click',
      e => {
        if (dragged && e.target.closest?.('.navfab')) {
          e.stopImmediatePropagation();
          e.preventDefault();
          dragged = false;
        }
      },
      true,
    );
    addEventListener('resize', () => {
      if (pos) put(pos);
    });
  }
}

// メニューの今いるページの項目が、横にはみ出して隠れないようにする
{
  const ul = document.querySelector('.site-nav ul'),
    cur = ul?.querySelector('[aria-current="page"]');
  if (ul && cur) {
    const l = cur.offsetLeft - ul.offsetLeft,
      r = l + cur.offsetWidth;
    if (r > ul.scrollLeft + ul.clientWidth) ul.scrollLeft = r - ul.clientWidth + 16;
    else if (l < ul.scrollLeft) ul.scrollLeft = Math.max(0, l - 16);
  }
}

/* ---------- メニューのその他：PC の上のメニューが1列に入りきらない幅では、うしろの項目から「その他」にまとめる ---------- */
// いま開いているページの項目は、まとめずに残す。英語にして文字が長くなったときも、幅が変わるたびに並べなおす
{
  const ul = document.querySelector('.site-nav > ul'),
    more = ul?.querySelector('.nav-more'),
    pop = document.getElementById('navMore');
  if (ul && more && pop && pop.showPopover) {
    const items = [...ul.children].filter(li => li !== more);
    const list = pop.querySelector('ul'),
      btn = more.querySelector('button');
    let rq = 0,
      busy = false;
    const fit = () => {
      rq = 0;
      busy = true;
      for (const li of items) li.hidden = false;
      more.hidden = true;
      const hid = [];
      if (ul.clientWidth && ul.scrollWidth > ul.clientWidth + 1) {
        more.hidden = false;
        for (let i = items.length - 1; i >= 0 && ul.scrollWidth > ul.clientWidth + 1; i--) {
          if (items[i].querySelector('[aria-current="page"]')) continue;
          items[i].hidden = true;
          hid.unshift(items[i]);
        }
      }
      list.replaceChildren(
        ...hid.map(li => {
          const c = li.cloneNode(true);
          c.hidden = false;
          c.removeAttribute('class');
          return c;
        }),
      );
      if (!hid.length && pop.matches(':popover-open')) pop.hidePopover();
      requestAnimationFrame(() => {
        busy = false;
      });
    };
    const later = () => {
      if (!busy && !rq) rq = requestAnimationFrame(fit);
    };
    if ('ResizeObserver' in window) {
      const ro = new ResizeObserver(later);
      ro.observe(ul);
      items.forEach(li => ro.observe(li));
    }
    addEventListener('resize', later);
    fit();
    // 「その他」の一覧は、ボタンの下に右をそろえて出す
    const place = () => {
      const r = btn.getBoundingClientRect();
      Object.assign(pop.style, {
        position: 'fixed',
        inset: 'auto',
        margin: '0',
        top: `${Math.round(r.bottom + 6)}px`,
        left: `${Math.round(Math.max(8, r.right - pop.offsetWidth))}px`,
      });
    };
    pop.addEventListener('toggle', e => {
      btn.setAttribute('aria-expanded', String(e.newState === 'open'));
      if (e.newState === 'open') place();
      else pop.removeAttribute('style');
    });
    addEventListener(
      'scroll',
      () => {
        if (pop.matches(':popover-open')) pop.hidePopover();
      },
      { passive: true },
    );
  }
}

/* ---------- ランキング・ゴール集の名前：長い名前は文字を少し小さくして1行に収める（省略しない） ---------- */
// まとめて「戻す → 測る → 縮める」の順に行う（1つずつ測ると、そのたびにページ全体の配置を計算しなおして重くなるため）
{
  const fitAll = ns => {
    ns.forEach(n => {
      n.style.fontSize = '';
      n.style.lineHeight = '';
    });
    const m = ns
      .map(n =>
        n.clientWidth ? { n, cw: n.clientWidth, sw: n.scrollWidth, h: n.getBoundingClientRect().height } : null,
      )
      .filter(x => x && x.sw > x.cw + 1);
    // 文字の幅は大きさにほぼ比例するので、はみ出した割合だけ縮める（0.04 きざみ・0.7 まで）
    m.forEach(x => {
      x.k = Math.max(0.7, Math.floor((x.cw / x.sw) * 25) / 25);
      x.n.style.lineHeight = x.h + 'px';
      x.n.style.fontSize = x.k.toFixed(2) + 'em';
    });
    // まだはみ出すものだけ、もう少し縮める（ほとんどない）
    m.filter(x => x.n.scrollWidth > x.n.clientWidth + 1).forEach(x => {
      while (x.n.scrollWidth > x.n.clientWidth + 1 && x.k > 0.7) {
        x.k -= 0.04;
        x.n.style.fontSize = x.k.toFixed(2) + 'em';
      }
    });
  };
  const ro = new ResizeObserver(es => {
    const ns = es
      .filter(e => {
        const w = Math.round(e.contentRect.width);
        if (e.target._fitW === w) return false;
        e.target._fitW = w;
        return true;
      })
      .map(e => e.target);
    if (ns.length) fitAll(ns);
  });
  document.querySelectorAll('.rank li > span:nth-child(3)').forEach(n => ro.observe(n));
}

/* ---------- 絞り込みのチップ ---------- */
{
  const SEL = '.seg button';
  // チップの幅を整数の px にそろえる（幅が半端だと、iPhone で枠の右の線だけ細く見えるため）
  const snapChips = root => {
    const bs = [...root.querySelectorAll(SEL)].filter(b => b.offsetParent);
    bs.forEach(b => {
      b.style.width = '';
    });
    const ws = bs.map(b => b.getBoundingClientRect().width);
    bs.forEach((b, i) => {
      b.style.width = Math.ceil(ws[i]) + 'px';
    });
  };
  const run = () => snapChips(document);
  run();
  document.fonts?.ready.then(run);
  let t;
  addEventListener('resize', () => {
    clearTimeout(t);
    t = setTimeout(run, 100);
  });
}

/* ---------- 誕生日（日本時間の今日から数える。HTML は src/lib/bday.js でビルド時と同じものを作る） ---------- */
let people = [];
try {
  people = JSON.parse(document.getElementById('bday-data')?.textContent || '[]');
} catch {
  people = [];
}
const { soon, today } = bdayState(people);
const h = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
// 呼び方：マスコットは「選手」を付けない
const callName = p => (p.mascot ? p.name : `${p.name}選手`);

// ページ上の「お誕生日おめでとう！」：ビルドした日と今日が同じなら、ビルドした HTML のまま（作り直さない＝ずれない）
const hbd = document.getElementById('hbd');
if (hbd && hbd.dataset.key !== bdayKey(today)) {
  let plUrls = {};
  try {
    plUrls = JSON.parse(document.getElementById('pl-urls')?.textContent || '{}');
  } catch {
    plUrls = {};
  }
  hbd.innerHTML = hbdHtml(today, plUrls);
  hbd.dataset.key = bdayKey(today);
  hbd.hidden = !today.length;
}
if (hbd && today.length && !reduced && !sessionStorageGet('confetti')) {
  // 紙吹雪の部品は、誕生日の当日だけ読み込む（ふだんのページを軽くするため）。1回のタブで1度だけ
  import('canvas-confetti')
    .then(({ default: lib }) => {
      const confetti = lib.create(null, { resize: true, useWorker: false }); // Worker は CSP で止まるので使わない
      const colors = ['#E62E8B', '#F5C84A', '#FFFFFF', '#E62E8B', '#F2A93B'];
      confetti({ particleCount: 120, spread: 80, origin: { y: 0.25 }, colors, disableForReducedMotion: true });
      setTimeout(
        () =>
          confetti({
            particleCount: 80,
            angle: 60,
            spread: 60,
            origin: { x: 0, y: 0.5 },
            colors,
            disableForReducedMotion: true,
          }),
        400,
      );
      setTimeout(
        () =>
          confetti({
            particleCount: 80,
            angle: 120,
            spread: 60,
            origin: { x: 1, y: 0.5 },
            colors,
            disableForReducedMotion: true,
          }),
        700,
      );
      sessionStorageSet('confetti', '1');
    })
    .catch(() => {
      /* 読み込めなくてもお祝いの表示はそのまま */
    });
}
function sessionStorageGet(k) {
  try {
    return sessionStorage.getItem(k);
  } catch {
    return null;
  }
}
function sessionStorageSet(k, v) {
  try {
    sessionStorage.setItem(k, v);
  } catch {
    /* noop */
  }
}

// 「もうすぐ誕生日」：こちらもビルドした日と同じなら、そのまま
for (const box of document.querySelectorAll('.bday[data-bday]')) {
  if (box.dataset.key === bdayKey(soon)) continue;
  box.innerHTML = soonHtml(soon);
  box.dataset.key = bdayKey(soon);
  box.hidden = !soon.length;
}

// 選手名鑑の誕生日表示
for (const e of document.querySelectorAll('[data-birth]')) {
  const b = bdayInfo(e.dataset.birth);
  if (!b) continue;
  if (e.dataset.ageOut) {
    const o = document.getElementById(e.dataset.ageOut);
    if (o) o.textContent = String(b.age);
  }
  if (b.days > 31) continue;
  const slot = e.querySelector('[data-bslot]');
  if (slot) {
    const c = h('span', slot.dataset.bslot);
    c.innerHTML = icon('cake');
    c.append(b.days === 0 ? '今日が誕生日！' : `あと${b.days}日`);
    slot.replaceWith(c);
  }
}

/* ---------- 同じ誕生日の人（誕生日を押すと開く。Popover API） ---------- */
let bdPop;
function openBday(birth) {
  if (!birth) return;
  const [, m, d] = birth.split('-').map(Number);
  const md = birth.slice(5);
  const same = people.filter(p => p.birth && p.birth.slice(5) === md);
  const month = people
    .filter(p => p.birth && Number(p.birth.slice(5, 7)) === m && p.birth.slice(5) !== md)
    .sort((a, b) => a.birth.slice(8).localeCompare(b.birth.slice(8)));
  if (!bdPop) {
    bdPop = h('div', 'bdpop');
    bdPop.popover = 'auto';
    bdPop.id = 'bdpop';
    bdPop.setAttribute('role', 'dialog');
    document.body.append(bdPop);
  }
  bdPop.textContent = '';
  const close = h('button', 'x', '×');
  close.type = 'button';
  close.setAttribute('aria-label', '閉じる');
  close.addEventListener('click', () => bdPop.hidePopover());
  const t = h('div', 'ttl');
  t.innerHTML = icon('cake');
  t.append(`${m}月${d}日生まれ`);
  bdPop.append(close, t, h('div', 'k', 'テゲバの同じ誕生日'));
  const ul = h('ul');
  same.forEach(p => {
    const b = bdayInfo(p.birth);
    ul.append(
      h(
        'li',
        null,
        `${p.mascot ? `${p.name}（テゲバの公式マスコット）` : `${p.name}（背番号${p.no}・${p.pos}・${Number(p.birth.slice(0, 4))}年生まれ）`}${b && b.days === 0 ? '　今日が誕生日！' : ''}`,
      ),
    );
  });
  bdPop.append(ul);
  if (same.length === 1) bdPop.append(h('p', 'note', `テゲバで${m}月${d}日生まれは${callName(same[0])}だけ！`));
  if (month.length)
    bdPop.append(
      h('div', 'k', `同じ${m}月生まれのチームメイト`),
      h('p', null, month.map(p => `${p.name}（${m}/${Number(p.birth.slice(8))}）`).join('、')),
    );
  const wiki = h('a', 'wiki');
  wiki.innerHTML = icon('star');
  wiki.append(`${m}月${d}日生まれの有名人を見る`);
  wiki.href = `https://ja.wikipedia.org/wiki/${m}%E6%9C%88${d}%E6%97%A5#%E8%AA%95%E7%94%9F%E6%97%A5`;
  wiki.target = '_blank';
  wiki.rel = 'noopener noreferrer';
  bdPop.append(
    h('div', 'k', '同じ誕生日の有名人'),
    wiki,
    h('span', 'wsrc', `Wikipedia「${m}月${d}日」の誕生日の一覧が開きます`),
    h('div', 'k', `あなたも${m}月${d}日生まれ？`),
  );
  // ポストは短い文（1行目＋ハッシュタグ）とリンクカード（/s/b-1218/。中身は tools/postcards.mjs が作る）
  const lines = sameBdayText(same, md, SITE.hashtags).split('\n');
  const a = h('a', 'postbtn xbtn');
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.href =
    'https://twitter.com/intent/tweet?' +
    new URLSearchParams({
      text: flatPost(`${lines[0]}\n${lines.at(-1)}`, ''),
      url: `${SITE.url}/s/b-${md.replace('-', '')}/`,
    }).toString();
  a.innerHTML = X_MARK;
  a.setAttribute('aria-label', '「同じ誕生日」をXでポスト');
  a.title = '「同じ誕生日」をXでポスト';
  bdPop.append(a);
  bdPop.showPopover();
  close.focus({ preventScroll: true });
}
document.addEventListener('click', e => {
  const b = e.target.closest?.('[data-bday-open]');
  if (b) {
    e.preventDefault();
    e.stopPropagation();
    openBday(b.dataset.bdayOpen);
  }
});

/* ---------- 次の試合（ヘッダーの今季の成績の横）：日本時間の今に合わせて秒読みを書き換える ---------- */
{
  const box = document.getElementById('seasonNext');
  let data = null;
  try {
    data = JSON.parse(document.getElementById('next-data')?.textContent || 'null');
  } catch {
    data = null;
  }
  if (box && data) {
    const q = k => box.querySelector(`[data-sn="${k}"]`);
    const set = (k, v) => {
      const e = q(k);
      if (e) e.textContent = v;
    };
    const boardBox = q('board');
    // ページに書き出してある空の得点板があればそれを使う（なければ作る）
    const pre = boardBox?.querySelector('.fb');
    const board = makeFlipBoard(document, pre);
    if (!pre) boardBox?.appendChild(board.el);
    let nx = null;
    const tick = () => {
      if (nx?.count) board.set(splitLeft(nx.target - Date.now()));
    };
    const draw = () => {
      nx = nextMatch(data.fixtures, data.matches, new Date());
      if (!nx) {
        box.hidden = true;
        const mn = document.querySelector('[data-sm="next"]');
        if (mn) mn.hidden = true;
        return;
      }
      box.dataset.mode = nx.mode;
      box.classList.toggle('is-count', nx.count);
      if (boardBox) boardBox.hidden = !nx.count;
      set('when', `${nx.tag}・${nx.when.replace(' キックオフ', '')}`);
      set('ha', nx.fx.ha === 'H' ? 'ホーム' : 'アウェイ');
      const haEl = q('ha');
      if (haEl) haEl.className = 'sn-ha ' + (nx.fx.ha === 'H' ? 'h' : 'a');
      set('club', nx.vs.replace(/戦$/, ''));
      const clubEl = q('club'),
        cu = clubUrl(nx.fx.opponent_full) || clubUrl(nx.fx.opponent);
      if (clubEl) {
        if (cu) clubEl.href = cu;
        else clubEl.removeAttribute('href');
      }
      const venEl = q('venue'),
        vu = venueMapUrl(nx.fx.venue);
      if (venEl) {
        venEl.textContent = nx.fx.venue || '';
        venEl.hidden = !nx.fx.venue;
        venEl.setAttribute('aria-label', `${nx.fx.venue}（Google マップで開く）`);
        if (vu) venEl.href = vu;
        else venEl.removeAttribute('href');
      }
      set('big', nx.count ? (nx.mode === 'today' ? '今日！キックオフまで' : 'キックオフまで') : nx.big);
      // トップ以外のページの、たたんだ1行（「次の試合 あと〇日」）も同じに
      const mini = document.querySelector('[data-sm="big"]');
      if (mini) mini.textContent = nx.big;
    };
    draw();
    tick();
    // 秒読み：毎秒めくる。表示の切り替わり（当日・試合中など）は1分ごとに見直す
    let last = -1; // 200ms ごとに見て、秒が変わったときだけめくる（1秒ごとだと、めくるのが遅れることがあるため）
    setInterval(() => {
      const sec = Math.floor(Date.now() / 1000);
      if (sec === last) return;
      if (sec % 60 === 0 || (nx && nx.count && nx.target <= Date.now())) draw();
      last = sec;
      tick();
    }, 200);
  }
}

/* ---------- アコーディオン：開け閉めを覚える（同じタブの間）・#id へのリンクで中を開く ---------- */
{
  // 開いているアコーディオンの見出しは、上のメニューのすぐ下に貼りつく（--stick にメニューの高さ）
  // 目次（.toc）があるページは、目次もメニューの下に貼りつくので、その高さも足す（--navh はメニューだけの高さ）
  const nav = document.querySelector('.site-nav'),
    toc = document.querySelector('.toc');
  const h = el => (el ? el.getBoundingClientRect().height : 0);
  const stickH = () => h(nav) + h(toc);
  const setStick = () => {
    const s = document.documentElement.style;
    s.setProperty('--navh', `${Math.round(h(nav))}px`);
    s.setProperty('--stick', `${Math.round(stickH())}px`);
  };
  setStick();
  if ('ResizeObserver' in window) {
    const ro = new ResizeObserver(setStick);
    if (nav) ro.observe(nav);
    if (toc) ro.observe(toc);
  }
  // 画面をすべらせて t へ移る。途中でカードの高さが決まって行き先が動いても、毎回測り直すので着地はずれない。
  // 途中で自分で動かしたら（指・ホイール・キー）すぐ止める。done(着いたか) は終わったときに1回呼ぶ
  let stopGlide = null;
  const glide = (t, done = () => {}) => {
    stopGlide?.();
    const land = () => t.scrollIntoView({ block: 'start', behavior: 'instant' });
    if (reduced) {
      land();
      done(true);
      return;
    }
    const root = document.documentElement,
      px = v => parseFloat(v) || 0;
    const goal = () =>
      Math.max(
        0,
        Math.min(
          root.scrollHeight - innerHeight,
          t.getBoundingClientRect().top +
            scrollY -
            px(getComputedStyle(t).scrollMarginTop) -
            px(getComputedStyle(root).scrollPaddingTop),
        ),
      );
    const from = scrollY,
      ms = Math.min(1000, 450 + Math.abs(goal() - from) * 0.12);
    const ac = new AbortController();
    let raf = 0,
      t0 = 0;
    const end = ok => {
      cancelAnimationFrame(raf);
      ac.abort();
      stopGlide = null;
      done(ok);
    };
    stopGlide = () => end(false);
    for (const ev of ['wheel', 'touchstart', 'pointerdown', 'keydown'])
      addEventListener(ev, () => end(false), { passive: true, signal: ac.signal });
    const step = now => {
      t0 ||= now;
      const k = Math.min(1, (now - t0) / ms),
        e = k < 0.5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2;
      if (k === 1) {
        land();
        end(true);
        return;
      }
      scrollTo({ top: from + (goal() - from) * e, behavior: 'instant' });
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  };
  // 目次：いま読んでいるまとまりの名前を光らせる（スクロールスパイ）。光った名前が目次の外に隠れないよう横にずらす
  if (toc) {
    const links = [...toc.querySelectorAll('a[href^="#"]')];
    const secs = links.map(a => document.getElementById(a.getAttribute('href').slice(1)));
    const ul = toc.querySelector('ul');
    let rqT = 0,
      lock = 0,
      curI = -2; // lock：この時刻（ms）まで目次の印を動かさない（すべっている間は Infinity）
    const mark = i => {
      if (i === curI) return;
      curI = i;
      links.forEach((a, j) => {
        if (j === i) a.setAttribute('aria-current', 'location');
        else a.removeAttribute('aria-current');
      });
      toc.classList.toggle('on', i >= 0);
      const a = links[i];
      if (a && ul) {
        const l = a.offsetLeft - ul.offsetLeft,
          r = l + a.offsetWidth;
        if (r > ul.scrollLeft + ul.clientWidth) ul.scrollLeft = r - ul.clientWidth + 12;
        else if (l < ul.scrollLeft) ul.scrollLeft = Math.max(0, l - 12);
      }
    };
    // pin：目次で押した名前。ページの終わり近くでそれ以上下へ動けないときも、押した名前を光らせておく（自分でスクロールしたら外す）
    let pin = null;
    const spy = () => {
      rqT = 0;
      if (Date.now() < lock) return;
      if (pin && Math.abs(scrollY - pin.y) < 4) return mark(pin.i);
      pin = null;
      const y = stickH() + 24;
      let i = -1;
      secs.forEach((s, j) => {
        if (s && s.getBoundingClientRect().top <= y) i = j;
      });
      // いちばん下まで読んだら、画面の上半分に見出しがある最後のまとまり
      if (innerHeight + scrollY >= document.documentElement.scrollHeight - 2)
        secs.forEach((s, j) => {
          if (s && s.getBoundingClientRect().top < innerHeight / 2) i = Math.max(i, j);
        });
      mark(i);
    };
    addEventListener(
      'scroll',
      () => {
        if (!rqT) rqT = requestAnimationFrame(spy);
      },
      { passive: true },
    );
    addEventListener('resize', spy);
    document.addEventListener(
      'toggle',
      () => {
        if (!rqT) rqT = requestAnimationFrame(spy);
      },
      true,
    );
    // 押したら、そこまで画面をすべらせる（すべっているあいだは、押した名前を光らせたまま）。
    // 着いたあと、画面の外のカードの高さが決まりきったころ（下の reveal の 1.5 秒後）に、もう一度見出しを画面の上に合わせる。
    // 合わせなおすのは、いちばん最後に押したものだけ・着いたあと自分で動かしていないときだけ（続けて押すと前のところへ戻ってしまうため）
    let fix = 0,
      seq = 0;
    links.forEach((a, j) =>
      a.addEventListener('click', e => {
        e.preventDefault();
        e.stopPropagation();
        const hash = a.getAttribute('href'),
          t = secs[j];
        clearTimeout(fix);
        const n = ++seq;
        history.replaceState(null, '', hash);
        lock = Infinity;
        mark(j);
        if (!t) {
          lock = 0;
          return;
        }
        reveal(hash, true, ok => {
          if (n !== seq) return; // そのあいだに別の名前が押された
          lock = 0;
          if (!ok) {
            spy();
            return;
          }
          const y0 = scrollY;
          pin = { i: j, y: y0 };
          fix = setTimeout(() => {
            if (Math.abs(scrollY - y0) < 4) {
              t.scrollIntoView({ block: 'start' });
              pin = { i: j, y: scrollY };
            }
            spy();
          }, 1600);
        });
      }),
    );
    spy();
  }
  // 貼りついている見出しに .stuck（見た目を平らな帯に変える）
  const heads = [...document.querySelectorAll('details.acc > .acc-h')];
  let rq = 0;
  // 先に全部の位置を測ってから、まとめて印を付けかえる（測る・書くを交互にすると重くなるため）
  const markStuck = () => {
    rq = 0;
    const top = stickH() + 1;
    const on = heads.map(h => {
      const d = h.parentElement;
      return d.open && d.getBoundingClientRect().top < top - 1 && h.getBoundingClientRect().top <= top;
    });
    heads.forEach((h, i) => {
      if (h.classList.contains('stuck') !== on[i]) h.classList.toggle('stuck', on[i]);
    });
  };
  addEventListener(
    'scroll',
    () => {
      if (!rq) rq = requestAnimationFrame(markStuck);
    },
    { passive: true },
  );
  addEventListener('resize', markStuck);
  document.addEventListener('toggle', markStuck, true);
  markStuck();
  const accs = [...document.querySelectorAll('details[data-acc][id]')];
  const key = d => `tg:acc:${location.pathname}:${d.id}`;
  let bulk = false; // 「すべて閉じる」の最中は、1つずつの位置合わせをしない
  for (const d of accs) {
    const v = ss.get(key(d));
    if (v !== null) d.open = v === '1';
    d.addEventListener('toggle', () => {
      ss.set(key(d), d.open ? '1' : '0');
      // 上に貼りついた見出しで閉じたら、閉じた見出しが画面の上に来るように戻す（中身の分だけ飛ばない）
      if (!bulk && !d.open && d.getBoundingClientRect().top < stickH()) d.scrollIntoView({ block: 'start' });
    });
  }
  // すべて閉じる：開いているまとまり（中の小さいまとまりも）をまとめて閉じ、いま見ていたまとまりの見出しを画面の上に
  const closeAll = document.querySelector('.close-all');
  if (closeAll && accs.length) {
    const opened = () => [...document.querySelectorAll('main details[open]')];
    let rq2 = 0;
    // スマホでは、下へ読み進めているあいだは引っこめ、上へ戻るときだけ出す（カードの右下の X ボタンなどに重ならないように）
    let lastY = scrollY;
    const upd = () => {
      rq2 = 0;
      closeAll.hidden = !(scrollY > innerHeight * 0.8 && opened().length > 0);
      if (Math.abs(scrollY - lastY) > 8) {
        closeAll.classList.toggle('away', scrollY > lastY);
        lastY = scrollY;
      }
    };
    addEventListener(
      'scroll',
      () => {
        if (!rq2) rq2 = requestAnimationFrame(upd);
      },
      { passive: true },
    );
    document.addEventListener(
      'toggle',
      () => {
        if (!rq2) rq2 = requestAnimationFrame(upd);
      },
      true,
    );
    upd();
    closeAll.addEventListener('click', () => {
      const top = stickH() + 1;
      const cur =
        accs.find(d => {
          const r = d.getBoundingClientRect();
          return r.top <= top + 1 && r.bottom > top;
        }) || accs.find(d => d.getBoundingClientRect().bottom > top);
      bulk = true;
      for (const d of opened()) d.open = false;
      if (cur) cur.scrollIntoView({ block: 'start' });
      setTimeout(() => {
        bulk = false;
        if (cur) cur.scrollIntoView({ block: 'start' });
        upd();
      }, 60);
    });
  }
  // リンク先（#rank-〇〇 など）がたたまれた中にあれば、まわりを開いてからそこへ
  const reveal = (hash, smooth, done) => {
    if (!hash || hash === '#') return;
    let t = null;
    try {
      t = document.getElementById(decodeURIComponent(hash.slice(1)));
    } catch {
      t = null;
    }
    if (!t) return;
    // 飛んだ先がランキングのカードなら「いま選んだもの」の印を付ける（見た目は lively.css の .picked。次に別のところへ飛ぶまで残す）
    for (const c of document.querySelectorAll('.picked')) c.classList.remove('picked');
    if (t.matches('.card.rec')) {
      void t.offsetWidth;
      t.classList.add('picked');
    }
    for (let p = t; p; p = p.parentElement) if (p instanceof HTMLDetailsElement && !p.open) p.open = true;
    // 画面の外のカードは高さを仮に置いている（CSS の content-visibility）ので、いったん全部を配置してからそこへ。
    // 一度配置した高さは覚えておかれるので、少したって元に戻してもずれない
    const root = document.documentElement;
    root.classList.add('cv-all');
    setTimeout(() => root.classList.remove('cv-all'), 1500);
    requestAnimationFrame(() => {
      if (smooth) glide(t, done);
      else t.scrollIntoView({ block: 'start', behavior: 'auto' });
    });
    // ほかのページから来たとき：あとから上の中身の高さが変わると、見出しがメニューの下に隠れる。読む人がまだ動かしていなければ、位置を合わせ直す
    if (!smooth) {
      const stop = new AbortController();
      for (const ev of ['wheel', 'touchstart', 'pointerdown', 'keydown'])
        addEventListener(ev, () => stop.abort(), { passive: true, once: true, signal: stop.signal });
      const again = () => {
        if (!stop.signal.aborted) t.scrollIntoView({ block: 'start', behavior: 'auto' });
      };
      addEventListener('load', again, { once: true, signal: stop.signal });
      setTimeout(() => {
        again();
        stop.abort();
      }, 1600);
    }
  };
  reveal(location.hash, false);
  addEventListener('hashchange', () => reveal(location.hash, true));
  // 「メニュー」の一覧から、ページの途中（ランキングの「出場」・日程のカレンダーなど）へ飛ぶとき：いきなり途中を出さず、画面をすべらせて行く
  //   同じページ：いまの位置から。ほかのページ：# を外して開き（ブラウザが先に飛ばないように）、ページの頭からすべる。行き先は sessionStorage の tg:glide で渡す
  const goHash = (hash, push) => {
    history[push ? 'pushState' : 'replaceState'](null, '', location.pathname + location.search + hash);
    dispatchEvent(new HashChangeEvent('hashchange')); // 上の reveal と、ほかの部品（投稿フォームを開く・名鑑の並べかえなど）に知らせる
  };
  document.getElementById('navSheet')?.addEventListener('click', e => {
    const a = e.target.closest('a[href*="#"]');
    if (
      !a ||
      a.hash.length < 2 ||
      a.origin !== location.origin ||
      e.button ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey
    )
      return;
    if (a.pathname === location.pathname) {
      e.preventDefault();
      e.stopPropagation();
      goHash(a.hash, a.hash !== location.hash);
      return;
    }
    const to = a.pathname + a.search;
    ss.set('tg:glide', JSON.stringify({ to, hash: a.hash }));
    if (ss.get('tg:glide') === null) return; // 保存できない端末では、ふつうのリンクのまま
    e.preventDefault();
    location.assign(to);
  });
  {
    let g = null;
    try {
      g = JSON.parse(ss.get('tg:glide'));
    } catch {
      g = null;
    }
    ss.set('tg:glide', null);
    if (g && !location.hash && g.to === location.pathname + location.search) {
      // ページの切りかえの動きが終わってから。待っているあいだに自分で動かしていたら、すべらせない
      const ac = new AbortController();
      const timer = setTimeout(
        () => {
          ac.abort();
          goHash(g.hash, false);
        },
        reduced ? 0 : 450,
      );
      for (const ev of ['wheel', 'touchstart', 'pointerdown', 'keydown'])
        addEventListener(
          ev,
          () => {
            clearTimeout(timer);
            ac.abort();
          },
          { passive: true, signal: ac.signal },
        );
    }
  }
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]');
    if (a && a.getAttribute('href').length > 1) {
      e.preventDefault();
      history.replaceState(null, '', a.getAttribute('href'));
      reveal(a.getAttribute('href'), true);
      return;
    }
    // 流れる帯などから、いまと同じ行き先をもう一度押したとき（hashchange が起きない）も、そこへ戻る
    const b = e.target.closest('a[href*="#"]');
    if (b && b.hash.length > 1 && b.href === location.href && !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) {
      e.preventDefault();
      reveal(b.hash, true);
    }
  });
}

/* ---------- 説明の吹き出しの位置：押した「?」「出典」のすぐ下に出す。「?」は、PC（マウス）ならカーソルを重ねても出て、押すと出たままになる ---------- */
{
  const GAP = 6;
  const EDGE = 8;
  const canHover = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const place = (b, p) => {
    const r = b.getBoundingClientRect();
    const w = p.offsetWidth;
    const h = p.offsetHeight;
    // 左右は「?」を真ん中に（画面からはみ出すときだけずらす）。下に入りきらず、上なら入るときだけ上に出す
    const left = Math.max(
      EDGE,
      Math.min(r.left + r.width / 2 - w / 2, document.documentElement.clientWidth - w - EDGE),
    );
    const below = r.bottom + GAP;
    const above = r.top - GAP - h;
    const top = below + h > innerHeight - EDGE && above >= EDGE ? above : below;
    Object.assign(p.style, { position: 'fixed', inset: 'auto', margin: '0', left: `${left}px`, top: `${top}px` });
    p.style.visibility = '';
  };
  // カードがふわっと現れる途中で開いても離れないように、開いている間は「?」に合わせ続ける
  const follow = (b, p) => {
    if (!p.matches(':popover-open')) return;
    place(b, p);
    requestAnimationFrame(() => follow(b, p));
  };
  for (const b of document.querySelectorAll('button[popovertarget]')) {
    const p = document.getElementById(b.getAttribute('popovertarget'));
    if (!p?.matches('.pop') || !p.showPopover) continue;
    // 位置が決まるまで見せない（画面の真ん中に一瞬出るのを防ぐ）
    p.addEventListener('beforetoggle', e => {
      if (e.newState === 'open') p.style.visibility = 'hidden';
    });
    p.addEventListener('toggle', e => {
      if (e.newState === 'closed') {
        p.classList.remove('hov');
        p.removeAttribute('style');
      } else follow(b, p);
    });
    if (!canHover || !b.matches('.info')) continue;
    let t = 0;
    b.addEventListener('mouseenter', () => {
      clearTimeout(t);
      if (p.matches(':popover-open')) return;
      p.classList.add('hov');
      p.showPopover();
      place(b, p);
    });
    b.addEventListener('mouseleave', () => {
      if (p.classList.contains('hov'))
        t = setTimeout(() => {
          if (p.classList.contains('hov')) p.hidePopover();
        }, 100);
    });
    // 重ねて出ているときに押したら、閉じずに出したままにする
    b.addEventListener('click', e => {
      if (p.classList.contains('hov')) {
        e.preventDefault();
        p.classList.remove('hov');
      }
    });
  }
}

/* ---------- 説明の吹き出し（「?」「出典」）：画面をスクロールしたら閉じる（出したままだと、ずっとついてくる） ---------- */
{
  let openPop = null,
    fromY = 0;
  // toggle は泡立たないので capture で受ける
  document.addEventListener(
    'toggle',
    e => {
      if (!e.target.matches?.('.pop[popover]')) return;
      if (e.newState === 'open') {
        openPop = e.target;
        fromY = scrollY;
      } else if (openPop === e.target) openPop = null;
    },
    true,
  );
  // 指のわずかなぶれでは閉じない
  addEventListener(
    'scroll',
    () => {
      if (openPop && Math.abs(scrollY - fromY) > 8) {
        openPop.hidePopover();
        openPop = null;
      }
    },
    { passive: true },
  );
}

/* ---------- 選手名 → Jリーグ公式の選手ページ（ランキング・チャンピオン・首位交代・年齢一覧・出身地・同じ母校・記録まであと少し・スタメン図） ---------- */
{
  let urls = {};
  try {
    urls = JSON.parse(document.getElementById('pl-urls')?.textContent || '{}');
  } catch {
    urls = {};
  }
  linkPlayers(
    document,
    urls,
    '.rank .nm, .rp-who, .bcard .nm, .champ .nm, .cl-name, .school-links td:nth-child(2), .ms-list .who',
    ['.pitch .pl[data-name]', '.pl-n'],
  );
}
