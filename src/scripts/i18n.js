// 英語表示の切りかえ（ヘッダーの「English／日本語」ボタン）
// ・選んだ言語はこの端末に覚える（localStorage の tg:lang）。英語のときは、表示の前に <head> の小さなスクリプト（src/config/inline.js の LANG_EARLY）が
//   ページを隠して辞書（/i18n/en.json）を読み始め、ここで訳し終わったら見せる
// ・ページの文は要素ごとに辞書で引いて英語にする（src/lib/i18n.js）。あとから JS で足された・書きかえられた文も MutationObserver で訳す
// ・日本語に戻すときはページを読み直す（元の日本語の HTML に戻すため）
import { JP, makeNamer, makeKey, render, translateText, makePatterns, lookup } from '../lib/i18n.js';

const KEY = 'tg:lang';
const root = document.documentElement;
const SKIP = 'script,style,textarea,svg,code,pre,[data-noi18n]';
const SKIP_ATTR = 'script,style,svg,[data-noi18n]'; // 入力欄（textarea）は中身は訳さず、placeholder だけ訳す
const ATTRS = ['placeholder', 'aria-label', 'title', 'alt', 'data-label'];
let dict = null,
  namer = null,
  pats = [];
let changed = false; // 訳して文字が変わった（幅を測る部品に測りなおしてもらう）
const made = new WeakSet(); // 訳して入れた文字（もう一度は訳さない）
const missing = new Set(); // 辞書になかった型（確かめ用：window.__i18nMissing）

const getLang = () => {
  try {
    return localStorage.getItem(KEY) === 'en' ? 'en' : 'ja';
  } catch {
    return 'ja';
  }
};
const setLang = v => {
  try {
    localStorage.setItem(KEY, v);
  } catch {
    /* 覚えられなくても切りかえる */
  }
};

// 文の箱：.ss（文・節の箱）と span.nw（題名の最後の字と「?」を離さない箱）は、ほどいて親の文として訳す
const isBox = c =>
  c.tagName === 'SPAN' && (c.classList.contains('ss') || c.classList.contains('nw')) && !made.has(c.firstChild);

// 要素の中の並び：文字はつなぎ（.ss の箱と <wbr> はほどく）、子の要素は null
function parts(el) {
  const out = [],
    kids = [];
  let jp = false;
  const walk = n => {
    for (const c of n.childNodes) {
      if (c.nodeType === 3) {
        const t = c.nodeValue;
        if (!made.has(c) && JP.test(t)) jp = true;
        if (typeof out[out.length - 1] === 'string') out[out.length - 1] += t;
        else out.push(t);
      } else if (c.nodeType === 1) {
        if (c.tagName === 'WBR') continue;
        if (isBox(c)) {
          walk(c);
          continue;
        }
        out.push(null);
        kids.push(c);
      }
    }
  };
  walk(el);
  return { parts: out, kids, jp };
}

function doEl(el) {
  if (el.closest(SKIP)) return;
  const { parts: ps, kids, jp } = parts(el);
  if (!jp) return;
  const { key, vals } = makeKey(ps, namer);
  const tpl = lookup(key, dict, pats);
  if (tpl === undefined) {
    missing.add(key);
    return;
  }
  const out = render(tpl, vals, namer);
  const f = document.createDocumentFragment();
  const text = x => {
    const t = document.createTextNode(x);
    made.add(t);
    return t;
  };
  // スタメン図の名前の札は、日本語と同じく名・名字を別の箱にする（入らないときに2行にできるように。myxi.js の fitNames）
  if (el.classList.contains('xi-nm') && out.length === 1 && typeof out[0] === 'string' && out[0].includes(' ')) {
    const w = out[0].split(' '),
      last = w.pop();
    const box = s => {
      const b = document.createElement('span');
      b.className = 'nw';
      b.append(text(s));
      return b;
    };
    f.append(box(w.join(' ')), text(' '), box(last));
  } else
    for (const x of out) {
      if (typeof x === 'number') {
        if (kids[x]) f.append(kids[x]);
      } else f.append(text(x));
    }
  el.replaceChildren(f);
  changed = true;
}

function doAttrs(el) {
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (!v || !JP.test(v)) continue;
    const t = translateText(v, dict, namer, pats);
    if (t !== null) el.setAttribute(a, t);
    else missing.add(makeKey([v], namer).key);
  }
}

function translate(top) {
  const els = top.nodeType === 1 ? [top, ...top.querySelectorAll('*')] : [];
  // 文の箱（.ss）は親の要素の文としてまとめて訳すので、ここでは飛ばす
  for (const el of els) {
    if (el.tagName === 'WBR' || isBox(el)) continue;
    if (!el.closest(SKIP_ATTR)) doAttrs(el);
    if (!el.closest(SKIP)) doEl(el);
  }
}

function translateTitle() {
  const t = translateText(document.title, dict, namer, pats);
  if (t !== null) document.title = t;
  else if (JP.test(document.title)) missing.add(makeKey([document.title], namer).key);
}

let observing = false;
function observe() {
  if (observing) return;
  observing = true;
  let queue = new Set(),
    busy = false;
  let refit = 0;
  const flush = () => {
    busy = false;
    const q = queue;
    queue = new Set();
    changed = false;
    for (const n of q) if (n.isConnected) translate(n);
    // あとから書きかわった文を訳したときも、幅を測る部品（チップ・スタメン図の名前など）に測りなおしてもらう
    if (changed) {
      clearTimeout(refit);
      refit = setTimeout(() => dispatchEvent(new Event('resize')), 50);
    }
  };
  new MutationObserver(recs => {
    for (const r of recs) {
      if (r.type === 'attributes') {
        if (r.target.nodeType === 1) doAttrs(r.target);
        continue;
      }
      const t = r.type === 'characterData' ? r.target.parentElement : r.target;
      if (!t) continue;
      // 書きかわった文は、その文を持つ要素（文の箱の外）から訳しなおす
      let e = t;
      while (e.parentElement && isBox(e)) e = e.parentElement;
      queue.add(e);
      for (const n of r.addedNodes) if (n.nodeType === 1) queue.add(n);
    }
    if (!busy) {
      busy = true;
      queueMicrotask(flush);
    }
  }).observe(document.body, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: ATTRS,
  });
}

async function loadDict() {
  const p = window.__tgI18n || fetch('/i18n/en.json').then(r => r.json());
  const d = await p;
  dict = d.dict;
  namer = makeNamer(d.names);
  pats = makePatterns(dict);
}

export async function toEnglish() {
  try {
    await loadDict();
    root.lang = 'en';
    translate(document.body);
    translateTitle();
    observe();
    // 文字の長さが変わったので、幅を測って決めている部品（絞り込みのチップなど。site.js）に測りなおしてもらう
    dispatchEvent(new Event('resize'));
  } catch (e) {
    console.error('i18n', e);
  } finally {
    root.classList.remove('i18n-wait');
    window.__i18nMissing = missing;
  }
}

// 切りかえボタン（ヘッダーの .lang-btn）。英語のときは「日本語」、日本語のときは「English」と出す
function setupButtons() {
  const show = (b, en) => {
    b.textContent = en ? '日本語' : 'EN';
    b.lang = en ? 'ja' : 'en';
    b.setAttribute('aria-label', en ? '日本語で表示' : 'English');
  };
  // 「メニュー」の「知ってると便利」の切りかえ（押すとヘッダーのボタンを押したのと同じ。src/scripts/site.js）
  for (const s of document.querySelectorAll('.nt-lang')) s.textContent = getLang() === 'en' ? '日本語' : 'English';
  for (const b of document.querySelectorAll('.lang-btn')) {
    show(b, getLang() === 'en');
    b.addEventListener('click', () => {
      if (getLang() === 'en') {
        setLang('ja');
        location.reload();
      } else {
        setLang('en');
        show(b, true);
        toEnglish();
      }
    });
  }
}

export function initI18n() {
  setupButtons();
  if (getLang() === 'en') toEnglish();
  else root.classList.remove('i18n-wait');
}
