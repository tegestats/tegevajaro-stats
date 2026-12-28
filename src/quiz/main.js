// クイズの画面（今日のクイズ・図鑑・記録）。計算は core.js、記録の読み書きは store.js
// 問題の文は questions.json の日本語と英語（en）から出す。ボタンなどの文は、サイトの英語表示（src/quiz/dict.json）が訳す
import { PER_TITLE, MARKS, dayQuestions, answer, findLog, isAgain, outcome, totals, zukan, award, sourceUrl, addDays, weekday } from './core.js';
import { load, save, today, testShift, setTestShift } from './store.js';

const app = document.getElementById('quizApp');
const data = JSON.parse(document.getElementById('quiz-data').textContent);
// 問題の文は25問ずつ別のファイル（part.json.js）。使うファイルだけを1回読んで、ここに覚える
const texts = new Map(), files = new Map();
const full = q => ({ ...q, ...texts.get(q.id) });
function read(p) {
  if (!files.has(p)) files.set(p, fetch(`${app.dataset.src}${p}.json`).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(list => { for (const q of list) texts.set(q.id, q); })
    .catch(e => { files.delete(p); throw e; }));
  return files.get(p);
}
const TEST = !!app.dataset.test;
const root = document.documentElement;
const en = () => root.lang === 'en';
const LV = { easy: 'やさしい', normal: 'ふつう', hard: '難問', super: '超難問' };
const RES = { n: 'ノーヒント正解', h: 'ヒントあり正解', x: '不正解' };
const YES = ['正解！', 'お見事！', 'てげすごい！'];
const NO = ['おしい！これでまた1つくわしくなりました', 'ナイスチャレンジ！次は答えられます', 'これは覚えたら自慢できます'];

/** 要素を作る。文字はいつも文字として入れる（HTML としては読まない） */
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === false) continue;
    if (k === 'on') el.addEventListener('click', v);
    else if (k === 'class') el.className = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat().filter(x => x !== null && x !== undefined && x !== false));
  return el;
}
const btn = (label, cls, on, props) => h('button', { type: 'button', class: `qz-btn ${cls}`, on, ...props }, label);
/** 問題の文（日本語・英語）。サイトの辞書では訳さない。「3-1」の途中では改行しない */
const tx = (tag, cls, ja, e) => h(tag, { class: cls, 'data-noi18n': true }, (en() && e ? e : ja).replace(/(\d)-(?=\d)/g, '$1\u2060-\u2060'));
const shuffle = a => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

let view = location.hash === '#zukan' ? 'zukan' : location.hash === '#kiroku' ? 'kiroku' : 'today';
let day, list, at, ui, note;

function openQ(i) { at = i; ui = { order: shuffle([0, 1, 2, 3]), pick: -1, hint: 0 }; note = null; }
function start() {
  day = today(TEST);
  list = dayQuestions(data, day);
  const rec = load(), i = list.findIndex(x => !findLog(rec, x.k, x.q.id));
  openQ(i);   // -1 なら全部答えた
}

const sources = q => h('p', { class: 'qz-src' }, h('span', {}, '出典'), q.sources.filter(s => sourceUrl(s.url)).map(s => h('a', { href: sourceUrl(s.url), target: '_blank', rel: 'noopener noreferrer' }, s.name)));
const trivia = q => tx('p', 'qz-trivia', q.trivia, q.en.trivia);

function steps(rec) {
  return h('ol', { class: 'qz-steps' }, list.map((x, i) => {
    const l = findLog(rec, x.k, x.q.id);
    return h('li', {}, h('button', { type: 'button', class: `${l ? 'done' : ''}${i === at ? ' now' : ''}`, 'aria-current': i === at ? 'step' : undefined, on: () => { openQ(i); draw(true); } }, LV[x.lv], l && h('small', {}, '答えた')));
  }));
}

function choices(q, l) {
  return h('div', { class: 'qz-choices', role: 'group', 'aria-label': '答えを選ぶ' }, ui.order.map(c => {
    const label = tx('span', '', q.choices[c], q.en.choices[c]);
    if (!l) return h('button', { type: 'button', class: 'qz-c', 'data-c': c, 'aria-pressed': String(ui.pick === c), on: () => { ui.pick = c; draw(); app.querySelector(`[data-c="${c}"]`)?.focus({ preventScroll: true }); } }, label);
    const ok = c === q.answer;
    return h('div', { class: `qz-c${ok ? ' ok' : ''}${c === l.c ? ' mine' : ''}` }, label, ok ? h('small', {}, '正解') : c === l.c ? h('small', {}, 'あなたの答え') : null);
  }));
}

function hintBox(q) {
  if (ui.hint === 2) return h('p', { class: 'qz-hint' }, h('b', {}, 'ヒント'), tx('span', '', q.hint, q.en.hint));
  if (ui.hint === 1) return h('div', { class: 'qz-hint' }, h('p', {}, 'ここからはヒントあり正解になります'),
    h('div', { class: 'qz-row' }, btn('ヒントを見る', 'qz-sub', () => { ui.hint = 2; draw(); }), btn('見ない', 'qz-text', () => { ui.hint = 0; draw(); })));
  return btn('ヒント', 'qz-text', () => { ui.hint = 1; draw(); });
}

function decide() {
  const { k, q } = list[at], rec = load();
  const got = answer(rec, { k, q, c: ui.pick, h: ui.hint === 2, day, titles: data.titles });
  save(rec);
  note = { ...got, word: Math.floor(Math.random() * 3) };
  draw(true);
}

const titleName = t => tx('b', 'qz-title', t.name, t.en);

function result(rec, q, l) {
  const o = outcome(l, q), w = note?.word ?? 0;
  const next = list.findIndex(x => !findLog(rec, x.k, x.q.id));
  return h('div', { class: 'qz-result' },
    h('p', { class: 'qz-say', tabindex: '-1', id: 'qzSay' }, o === 'x' ? NO[w] : YES[w]),
    q.status === 'void' ? h('p', { class: 'qz-small' }, 'この問題は、全員正解になりました') : o !== 'x' && h('p', { class: 'qz-small' }, RES[o]),
    trivia(q), sources(q),
    note?.stamp && h('div', { class: 'qz-got' }, h('span', { class: 'qz-stamp pop', 'aria-hidden': 'true' }), h('span', {}, '今日のスタンプをもらいました')),
    note?.mark ? h('p', { class: 'qz-got' }, h('b', {}, `スタンプ${note.mark}個の記念の刻印`)) : null,
    (note?.titles || []).map(t => h('p', { class: 'qz-got' }, h('span', {}, '新しい称号'), titleName(t))),
    next >= 0 ? btn('次の問題', 'qz-main', () => { openQ(next); draw(true); }) : btn('図鑑を見る', 'qz-main', () => go('zukan')));
}

/** この画面で使う問題のうち、まだ読んでいないもの */
const missing = rec => ({ today: at < 0 ? [] : list.map(x => x.q), zukan: zukan(rec, data.questions), kiroku: [] })[view].filter(q => !texts.has(q.id));
let failed = false;
function waiting() {
  if (failed) return h('section', { class: 'card qz-card' }, h('p', { class: 'qz-say' }, '問題を読みこめませんでした'), h('p', { class: 'qz-small' }, '電波のよいところで、もう一度ためしてください'), btn('もう一度読みこむ', 'qz-main', () => { failed = false; draw(); }));
  return h('p', { class: 'qz-small' }, 'クイズを用意しています…');
}

function viewToday(rec) {
  if (at < 0) return [steps(rec), h('section', { class: 'card qz-card' },
    h('p', { class: 'qz-say', tabindex: '-1', id: 'qzSay' }, '今日の分は全部答えました'),
    h('p', { class: 'qz-small' }, '次の問題は、0時に出ます'),
    btn('図鑑を見る', 'qz-main', () => go('zukan')))];
  const { k } = list[at], q = full(list[at].q), l = findLog(rec, k, q.id);
  return [steps(rec), h('section', { class: 'card qz-card' },
    isAgain(rec, k, q.id) && h('p', { class: 'qz-again' }, 'おさらい'),
    tx('h2', 'qz-q', q.q, q.en.q),
    choices(q, l),
    l ? result(rec, q, l) : [btn('これで答える', 'qz-main', decide, { disabled: ui.pick < 0 }), hintBox(q)])];
}

function viewZukan(rec) {
  const all = zukan(rec, data.questions).map(full);
  if (!all.length) return [h('section', { class: 'card qz-card' }, h('p', { class: 'qz-say' }, '図鑑はこれから'), h('p', { class: 'qz-small' }, '答えた問題の豆知識が、ここにたまります'), btn('今日のクイズへ', 'qz-main', () => go('today')))];
  const genres = [...new Set(all.map(q => q.genre))];
  return [h('p', { class: 'qz-count' }, h('b', {}, String(all.length)), h('span', {}, '個の豆知識')),
    genres.map(g => { const qs = all.filter(q => q.genre === g);
      return h('section', { class: 'qz-genre' }, h('h2', { class: 'links-h' }, g),
        h('ul', {}, qs.map(q => h('li', { class: 'card' }, tx('h3', '', q.title, q.en.title), tx('b', '', q.choices[q.answer], q.en.choices[q.answer]), trivia(q), sources(q))))); })];
}

function months(rec) {
  const first = rec.days[0] || day, out = [], set = new Set(rec.days);
  for (let m = day.slice(0, 7); m >= first.slice(0, 7); m = addDays(`${m}-01`, -1).slice(0, 7)) out.push(m);
  const one = m => {
    const cells = [], d0 = `${m}-01`;
    for (let i = 0; i < weekday(d0); i++) cells.push(h('i', { class: 'none' }));
    for (let d = d0; d.startsWith(m); d = addDays(d, 1)) cells.push(h('i', { class: `${set.has(d) ? 'on' : ''}${d === day ? ' now' : ''}` }, String(+d.slice(8))));
    const n = rec.days.filter(d => d.startsWith(m)).length;
    return h('div', { class: 'qz-month', role: 'img', 'aria-label': `${+m.slice(5)}月のスタンプ：${n}個` }, h('p', {}, `${+m.slice(0, 4)}年${+m.slice(5)}月`), h('div', { class: 'qz-cells', 'aria-hidden': 'true', 'data-noi18n': true }, cells));
  };
  return [h('div', { class: 'qz-months' }, out.slice(0, 3).map(one)),
    out.length > 3 && h('details', { class: 'qz-old' }, h('summary', {}, '前の月も見る'), h('div', { class: 'qz-months' }, out.slice(3).map(one)))];
}

function viewKiroku(rec) {
  const t = totals(rec, data.questions), n = rec.days.length;
  const got = rec.titles.map(x => data.titles.find(y => y.id === x.id)).filter(Boolean);
  const num = (label, v) => h('div', {}, h('dt', {}, label), h('dd', {}, String(v)));
  return [
    h('section', { class: 'card qz-card' }, h('dl', { class: 'qz-nums' }, num('累計正解', t.right), num('ノーヒント正解', t.clean), num('難問の正解', t.hard))),
    h('section', { class: 'card qz-card' }, h('h2', { class: 'links-h' }, 'スタンプ'), h('p', { class: 'qz-count' }, h('b', {}, String(n)), h('span', {}, '個')), months(rec),
      h('ul', { class: 'qz-marks', 'aria-label': '記念の刻印' }, MARKS.map(m => h('li', { class: n >= m ? 'on' : '' }, h('b', {}, String(m)), h('span', { class: 'vh' }, n >= m ? '刻印ずみ' : 'これから'))))),
    h('section', { class: 'card qz-card' }, h('h2', { class: 'links-h' }, 'テゲサポ称号'),
      got.length >= data.titles.length ? h('p', { class: 'qz-say' }, 'コンプリート') : h('p', { class: 'qz-small' }, `あと${PER_TITLE - n % PER_TITLE}個のスタンプで、次の称号`),
      got.length > 0 && h('ul', { class: 'qz-titles' }, got.map(x => h('li', {}, titleName(x)))))];
}

// テスト用サイトだけの道具：日付をずらす・スタンプを足す・記録を消す
function testTools(rec) {
  const move = n => { setTestShift(n); start(); view = 'today'; draw(true); };
  return h('details', { class: 'qz-test', 'data-noi18n': true, ...(testOpen ? { open: true } : {}) }, h('summary', { on: () => { testOpen = !testOpen; } }, `テスト用の道具（いまは ${day}）`),
    h('div', { class: 'qz-row' },
      btn('次の日へ', 'qz-sub', () => move(testShift() + 1)),
      btn('次の土曜へ', 'qz-sub', () => move(testShift() + ((6 - weekday(day) + 7) % 7 || 7))),
      btn('今日にもどす', 'qz-sub', () => move(0)),
      btn('スタンプを7個足す', 'qz-sub', () => {
        let d = addDays(rec.days[0] || day, -1);
        for (let i = 0; i < 7; i++, d = addDays(d, -1)) rec.days.unshift(d);
        award(rec, data.titles, day); save(rec); view = 'kiroku'; draw(true);
      }),
      btn('記録を消す', 'qz-sub', () => { save({ v: 1, days: [], log: [], titles: [] }); move(0); })));
}
let testOpen = false;

const TABS = [['today', '今日のクイズ'], ['zukan', '図鑑'], ['kiroku', '記録']];
function go(v) { view = v; failed = false; if (v === 'today') start(); draw(true); }
/** 描き直す。focus＝画面が変わったので、上まで戻して見出しに注目を置く */
function draw(focus) {
  const rec = load(), need = missing(rec);
  if (need.length && !failed) Promise.all([...new Set(need.map(q => q.p))].map(read)).then(() => draw(focus), () => { failed = true; draw(); });
  app.replaceChildren(
    h('div', { class: 'qz-tabs', role: 'group', 'aria-label': 'クイズの画面' }, TABS.map(([v, l]) => h('button', { type: 'button', 'aria-pressed': String(v === view), on: () => go(v) }, l))),
    ...(need.length ? [waiting()] : { today: viewToday, zukan: viewZukan, kiroku: viewKiroku }[view](rec).flat(3).filter(Boolean)),
    h('p', { class: 'qz-small qz-keep' }, '記録はこのスマホの中だけに残ります'),
    ...(TEST ? [testTools(rec)] : []));
  if (!focus || need.length) return;
  const say = document.getElementById('qzSay');
  if (say && note) { say.focus({ preventScroll: true }); say.scrollIntoView({ block: 'center' }); }
  else if (app.getBoundingClientRect().top < 0) app.scrollIntoView();
}

start(); draw();
// 英語に切りかわったら、問題の文も入れかえる
new MutationObserver(() => draw()).observe(root, { attributes: true, attributeFilter: ['lang'] });
// 日付が変わってから戻ってきたら、新しい問題にする（答えを選んでいる途中は、そのまま）
document.addEventListener('visibilitychange', () => { if (!document.hidden && today(TEST) !== day && !(ui.pick >= 0 && !note)) { start(); draw(); } });
