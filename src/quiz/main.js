// クイズの画面（今日のクイズ・図鑑・記録）。パソコンは横に並べ、スマホは縦に積む。計算は core.js、記録の読み書きは store.js
// 問題の文は questions.json の日本語と英語（en）から出す。ボタンなどの文は、サイトの英語表示（src/quiz/dict.json）が訳す
import { PER_TITLE, MARKS, dayQuestions, answer, findLog, isAgain, outcome, totals, zukan, award, sourceUrl, addDays, weekday, backup, readBackup, restore } from './core.js';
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
/** その問題の文を読む。開いたままの古いページで、外した問題の文がもうないときは、読み直しをすすめる（待ち続けて固まらないように） */
let stale = false;
const readAll = qs => Promise.all([...new Set(qs.map(q => q.p))].map(read)).then(() => { if (qs.some(q => !texts.has(q.id))) { stale = true; throw new Error('old page'); } });
for (const q of data.questions) q.genre = data.genres[q.g];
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
// 線の絵（24×24）。図鑑のまとまり・ボール・ゴール
const IC = {
  '試合の記録': ['M12 3.4a8.6 8.6 0 100 17.2 8.6 8.6 0 000-17.2z', 'M12 8.2l3.6 2.6-1.4 4.2H9.8l-1.4-4.2z', 'M12 3.6v4.6M20.3 9.8l-4.7 1M17 19l-2.8-4M7 19l2.8-4M3.7 9.8l4.7 1'],
  '選手': ['M8.5 4L4 6.6l1.8 4L8 9.8V20h8V9.8l2.2.8 1.8-4L15.5 4a3.6 3.6 0 01-7 0z'],
  '歴史': ['M6 21V4', 'M6 5h12l-2.6 4L18 13H6'],
  'クラブ': ['M12 3.5l7 2.4v5.6c0 4.4-2.9 7.5-7 9-4.1-1.5-7-4.6-7-9V5.9z'],
  '対戦相手のクラブ': ['M12 21s6.6-6 6.6-11A6.6 6.6 0 005.4 10c0 5 6.6 11 6.6 11z', 'M12 7.6a2.4 2.4 0 100 4.8 2.4 2.4 0 000-4.8z'],
  goal: ['M3 20V5h18v15', 'M7.5 5v15M12 5v15M16.5 5v15M3 10h18M3 15h18'],
};
function icon(name, cls) {
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', class: `qz-ic ${cls || ''}`, 'aria-hidden': 'true' })) svg.setAttribute(k, v);
  for (const d of IC[name] || IC['クラブ']) { const e = document.createElementNS(NS, 'path'); e.setAttribute('d', d); svg.append(e); }
  return svg;
}
const btn = (label, cls, on, props) => h('button', { type: 'button', class: `qz-btn ${cls}`, on, ...props }, label);
/** 問題の文（日本語・英語）。サイトの辞書では訳さない。「3-1」の途中では改行しない */
const tx = (tag, cls, ja, e) => h(tag, { class: cls, 'data-noi18n': true }, (en() && e ? e : ja).replace(/(\d)-(?=\d)/g, '$1\u2060-\u2060'));
const shuffle = a => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

// 画面の広さ：パソコンは横に並べ、図鑑は1ページ20行（2列）。スマホは12行
const WIDE = matchMedia('(min-width: 1024px)'), PHONE = matchMedia('(max-width: 640px)');
const zk = { genre: '', page: 0, find: '', open: '' };   // 図鑑で見ているところ
let monthAt = 0;   // 記録のカレンダーで、いくつ前の月を見ているか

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

// 答えるたびに、ボールがゴールに近づく（まちがえても進む）
function steps(rec) {
  const done = list.map(x => !!findLog(rec, x.k, x.q.id)), next = done.indexOf(false);
  const ball = i => (i === next ? icon('試合の記録', `qz-ball${note ? ' roll' : ''}`) : h('span', { class: `qz-dot${done[i] ? ' on' : ''}`, 'aria-hidden': 'true' }));
  return h('ol', { class: 'qz-steps' }, list.map((x, i) => h('li', {}, ball(i),
    h('button', { type: 'button', class: `${done[i] ? 'done' : ''}${i === at ? ' now' : ''}`, 'aria-current': i === at ? 'step' : undefined, on: () => { openQ(i); draw(true); } }, LV[x.lv], done[i] && h('small', {}, '答えた')))),
  h('li', { class: `qz-goal${next < 0 ? ' in' : ''}` }, icon('goal'), next < 0 && icon('試合の記録', `qz-ball${note ? ' roll' : ''}`), h('b', {}, next < 0 ? 'ゴール！' : 'ゴール')));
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
  answeredAt = Date.now();
  note = { ...got, word: Math.floor(Math.random() * 3) };
  draw(true);
}

const titleName = t => tx('b', 'qz-title', t.name, t.en);

/** 次へ進むボタン。「これで答える」と同じ場所に出すので、続けて2回押しても飛ばないよう、答えた直後は反応しない */
let answeredAt = 0;
function nextBtn(rec) {
  const next = list.findIndex(x => !findLog(rec, x.k, x.q.id));
  const go1 = next >= 0 ? () => { openQ(next); draw(true); } : () => go('zukan');
  return btn(next >= 0 ? '次の問題' : '図鑑を見る', 'qz-main', () => { if (Date.now() - answeredAt > 600) go1(); });
}

function result(rec, q, l) {
  const o = outcome(l, q), w = note?.word ?? 0;
  return h('div', { class: 'qz-result' },
    h('p', { class: 'qz-say', tabindex: '-1', id: 'qzSay' }, o === 'x' ? NO[w] : YES[w]),
    q.status === 'void' ? h('p', { class: 'qz-small' }, 'この問題は、全員正解になりました') : o !== 'x' && h('p', { class: 'qz-small' }, RES[o]),
    trivia(q), sources(q),
    note?.stamp && h('div', { class: 'qz-got' }, h('span', { class: 'qz-stamp pop', 'aria-hidden': 'true' }), h('span', {}, '今日のスタンプをもらいました')),
    note?.mark ? h('p', { class: 'qz-got' }, h('b', {}, `スタンプ${note.mark}個の記念の刻印`)) : null,
    (note?.titles || []).map(t => h('p', { class: 'qz-got' }, h('span', {}, '新しい称号'), titleName(t))));
}

/** この画面で使う問題のうち、まだ読んでいないもの */
const recent = rec => (WIDE.matches ? zukan(rec, data.questions).slice(0, 4) : []);
const missing = rec => (view === 'today' ? [...(at < 0 ? [] : list.map(x => x.q)), ...recent(rec)] : []).filter(q => !texts.has(q.id));
let failed = false;
function waiting() {
  if (failed) return h('section', { class: 'card qz-card' }, h('p', { class: 'qz-say' }, '問題を読みこめませんでした'), h('p', { class: 'qz-small' }, '電波のよいところで、もう一度ためしてください'), btn('もう一度読みこむ', 'qz-main', () => { if (stale) location.reload(); else { failed = false; draw(); } }));
  return h('p', { class: 'qz-small' }, 'クイズを用意しています…');
}

/** 次の称号まで：7つの丸 */
function toTitle(rec) {
  const n = rec.days.length, left = PER_TITLE - (n % PER_TITLE);
  if (rec.titles.length >= data.titles.length) return h('p', { class: 'qz-say' }, 'コンプリート');
  return h('div', { class: 'qz-next' }, h('span', { class: 'qz-seven', 'aria-hidden': 'true' }, Array.from({ length: PER_TITLE }, (_, i) => h('i', { class: i < PER_TITLE - left ? 'on' : '' }))),
    h('p', { class: 'qz-small' }, `あと${left}個のスタンプで、次の称号`));
}
/** 今日のクイズの横（スマホでは下に、称号までの丸だけ） */
function side(rec) {
  const now = recent(rec).map(full);
  return h('aside', { class: 'qz-side' },
    h('section', { class: 'card qz-card' }, WIDE.matches && [h('h2', { class: 'links-h' }, 'スタンプ'), month(rec, day.slice(0, 7))], toTitle(rec)),
    now.length > 0 && h('section', { class: 'card qz-card' }, h('h2', { class: 'links-h' }, '最近の豆知識'),
      h('ul', { class: 'qz-recent' }, now.map(q => h('li', {}, h('button', { type: 'button', on: () => { Object.assign(zk, { genre: '', page: 0, find: '', open: q.id }); go('zukan'); } }, icon(q.genre), tx('span', '', q.title, q.en.title)))))));
}

function viewToday(rec) { return h('div', { class: 'qz-play' }, h('div', { class: 'qz-main-col' }, playing(rec)), side(rec)); }
function playing(rec) {
  if (at < 0) return [steps(rec), h('section', { class: 'card qz-card' },
    h('p', { class: 'qz-say', tabindex: '-1', id: 'qzSay' }, '今日の分は全部答えました'),
    h('p', { class: 'qz-small' }, '次の問題は、0時に出ます'),
    btn('図鑑を見る', 'qz-main', () => go('zukan')))];
  const { k } = list[at], q = full(list[at].q), l = findLog(rec, k, q.id);
  return [steps(rec), h('section', { class: 'card qz-card' },
    isAgain(rec, k, q.id) && h('p', { class: 'qz-again' }, 'おさらい'),
    tx('h2', 'qz-q', q.q, q.en.q),
    choices(q, l),
// 答える前のボタンと、答えたあとの結果は、同じ場所に出す（問題と選択肢を動かさない）
    h('div', { class: 'qz-after' }, l ? [nextBtn(rec), result(rec, q, l)] : [btn('これで答える', 'qz-main', decide, { disabled: ui.pick < 0 }), hintBox(q)]))];
}

// 図鑑：1行に1つのリストを、1ページずつめくる。どれだけたまっても、ページの長さは変わらない
// まとまり（genre）は小さな一覧にあるので、見ているページの分だけ文を読む。検索のときだけ全部読む
const hitText = q => [q.title, q.choices[q.answer], q.trivia, q.en.title, q.en.choices[q.answer]].join(' ').normalize('NFKC').toLowerCase().replace(/\s+/g, '');
function viewZukan(rec) {
  const all = zukan(rec, data.questions);
  if (!all.length) return h('section', { class: 'card qz-card qz-narrow' }, h('p', { class: 'qz-say' }, '図鑑はこれから'), h('p', { class: 'qz-small' }, '答えた問題の豆知識が、ここにたまります'), btn('今日のクイズへ', 'qz-main', () => go('today')));
  const chips = h('div', { class: 'qz-chips', role: 'group', 'aria-label': '図鑑のまとまり' });
  const find = h('input', { type: 'search', class: 'qz-find', placeholder: '豆知識をさがす', 'aria-label': '豆知識をさがす', autocomplete: 'off' });
  const album = h('div', { class: 'qz-album' });
  find.value = zk.find;
  const paint = () => {
    const names = ['', ...data.genres.filter(g => all.some(q => q.genre === g))];
    const count = g => String(g ? all.filter(q => q.genre === g).length : all.length);
    const pick = g => { Object.assign(zk, { genre: g, page: 0, open: '' }); paint(); };
    if (PHONE.matches) {   // スマホは何段にもならないように、選ぶ欄1つ
      const sel = h('select', { class: 'qz-find', 'aria-label': '図鑑のまとまり' }, names.map(g => h('option', { value: g }, `${g || '全部'}（${count(g)}）`)));
      sel.value = zk.genre;
      sel.addEventListener('change', () => { pick(sel.value); chips.querySelector('select').focus(); });
      chips.replaceChildren(sel);
    } else {
      chips.replaceChildren(...names.map(g => h('button', { type: 'button', 'aria-pressed': String(zk.genre === g), on: () => { pick(g); chips.children[names.indexOf(g)].focus(); } }, g && icon(g), h('span', {}, g || '全部'), h('b', { 'data-noi18n': true }, count(g)))));
    }
    fill();
  };
  let turned = 0;
  const fill = () => {
    const word = zk.find.normalize('NFKC').toLowerCase().replace(/\s+/g, ''), size = WIDE.matches ? 20 : 12;
    let qs = all.filter(q => !zk.genre || q.genre === zk.genre);
    const get = xs => { const need = xs.filter(q => !texts.has(q.id)); if (!need.length) return true;
      if (failed) album.replaceChildren(waiting());
      else readAll(need).then(fill, () => { failed = true; fill(); });
      return false; };
    if (word) { if (!get(qs)) return; qs = qs.filter(q => hitText(full(q)).includes(word)); }
    const pages = Math.max(1, Math.ceil(qs.length / size));
    zk.page = Math.min(zk.page, pages - 1);
    const here = qs.slice(zk.page * size, (zk.page + 1) * size);
    if (!get(here)) return;
    const wide = WIDE.matches, sel = here.find(q => q.id === zk.open) || (wide ? here[0] : null);
    const turn = n => {
      zk.page += n;
      zk.open = '';
      turned = n;
      fill();
    };
    const sheet = h('ul', { class: 'qz-sheet' }, here.map(full).map(q => h('li', {}, h('button', { type: 'button', class: 'qz-seal', 'data-id': q.id, 'aria-pressed': wide ? String(q.id === sel?.id) : undefined,
      on: () => { zk.open = q.id; if (wide) { fill(); album.querySelector(`[data-id="${q.id}"]`)?.focus({ preventScroll: true }); } else openSeal(q, here); } },
    icon(q.genre), tx('span', '', q.title, q.en.title), tx('b', '', q.choices[q.answer], q.en.choices[q.answer])))),
    pages > 1 && Array.from({ length: size - here.length }, () => h('li', { class: 'qz-empty', 'aria-hidden': 'true' })));
    const pager = pages > 1 && h('div', { class: 'qz-pager' }, btn('前のページ', 'qz-sub', () => turn(-1), { disabled: zk.page === 0 }),
      h('span', { 'data-noi18n': true, 'aria-live': 'polite' }, `${zk.page + 1} / ${pages}`), btn('次のページ', 'qz-sub', () => turn(1), { disabled: zk.page === pages - 1 }));
    album.replaceChildren(...(here.length ? [h('div', { class: 'qz-book' }, sheet, pager || ''), ...(wide && sel ? [h('section', { class: 'card qz-card qz-peek', 'aria-live': 'polite' }, seal(full(sel)))] : [])] : [h('p', { class: 'qz-small qz-keep' }, '見つかりませんでした')]));
    if (!wide && sel) openSeal(full(sel), here);
    if (!turned) return;
    // めくったとき：1回だけ動かし、押したボタンに注目を残す（文の読みこみを待ったあとでも）
    album.querySelector('.qz-sheet')?.classList.add(turned > 0 ? 'fwd' : 'back');
    const [prev, next] = album.querySelectorAll('.qz-pager button'), to = turned > 0 ? next : prev;
    (to.disabled ? (to === next ? prev : next) : to).focus({ preventScroll: true });
    turned = 0;
  };
  find.addEventListener('input', () => { Object.assign(zk, { find: find.value, page: 0, open: '' }); fill(); });
  paint();
  return [h('div', { class: 'qz-bar' }, chips, find), album];
}
const seal = q => [h('p', { class: 'qz-kind' }, icon(q.genre), h('span', {}, q.genre)), tx('h2', 'qz-seal-t', q.title, q.en.title), tx('p', 'qz-ask', q.q, q.en.q), tx('b', 'qz-ans', q.choices[q.answer], q.en.choices[q.answer]), trivia(q), sources(q)];
/** スマホ：行を押すと、下からくわしい豆知識が出る。前へ・次へで、そのページの中をめくれる */
function openSeal(q, here) {
  app.querySelector('.qz-dlg')?.remove();
  const i = here.findIndex(x => x.id === q.id), box = h('dialog', { class: 'qz-dlg', 'aria-label': '豆知識' });
  const to = n => { zk.open = here[n].id; openSeal(full(here[n]), here); };
  box.append(h('div', { class: 'qz-card' }, seal(q), h('div', { class: 'qz-dlg-row' }, btn('前へ', 'qz-sub', () => to(i - 1), { disabled: i === 0 }), btn('閉じる', 'qz-main', () => box.close(), { autofocus: true }), btn('次へ', 'qz-sub', () => to(i + 1), { disabled: i === here.length - 1 }))));
  box.addEventListener('click', e => { if (e.target === box) box.close(); });
  box.addEventListener('close', () => { if (box.isConnected) { zk.open = ''; box.remove(); app.querySelector(`[data-id="${q.id}"]`)?.focus({ preventScroll: true }); } });
  app.append(box);
  box.showModal();
}

function month(rec, m) {
  const cells = [], d0 = `${m}-01`, set = new Set(rec.days);
  for (let i = 0; i < weekday(d0); i++) cells.push(h('i', { class: 'none' }));
  for (let d = d0; d.startsWith(m); d = addDays(d, 1)) cells.push(h('i', { class: `${set.has(d) ? 'on' : ''}${d === day ? ' now' : ''}` }, String(+d.slice(8))));
  const n = rec.days.filter(d => d.startsWith(m)).length;
  return h('div', { class: 'qz-month', role: 'img', 'aria-label': `${+m.slice(5)}月のスタンプ：${n}個` }, h('p', {}, `${+m.slice(0, 4)}年${+m.slice(5)}月`), h('div', { class: 'qz-cells', 'aria-hidden': 'true', 'data-noi18n': true }, cells));
}
/** カレンダー：スマホは1か月、パソコンは3か月ずつ。ボタンで前の月へ */
function months(rec) {
  const first = (rec.days[0] || day).slice(0, 7), all = [], n = WIDE.matches ? 3 : 1;
  for (let m = day.slice(0, 7); m >= first; m = addDays(`${m}-01`, -1).slice(0, 7)) all.push(m);
  monthAt = Math.max(0, Math.min(monthAt, all.length - n));
  const move = k => { monthAt += k; draw(); };
  return [h('div', { class: 'qz-months' }, all.slice(monthAt, monthAt + n).reverse().map(m => month(rec, m))),
    all.length > n && h('div', { class: 'qz-pager' }, btn('前の月', 'qz-sub', () => move(1), { disabled: monthAt + n >= all.length }), btn('次の月', 'qz-sub', () => move(-1), { disabled: monthAt === 0 }))];
}

// 記録の控え：ファイルに書き出し、あとから足し合わせて戻す。どこにも送らない
let told = '';   // 控えのボタンの下に出す知らせ
async function keepRecord() {
  const file = new File([backup(load())], `tegesta-quiz-${day}.json`, { type: 'application/json' });
  // スマホは共有の画面から保存先を選ぶ。使えないときと、パソコンはダウンロード
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(file);
  h('a', { href: url, download: file.name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
async function returnRecord(file) {
  const back = file.size < 5e6 ? readBackup(await file.text().catch(() => ''), day) : null;
  if (!back) told = 'クイズの控えではないようです';
  else {
    const rec = load(), n = restore(rec, back, data.titles, day);
    save(rec);
    told = n.stamps || n.facts ? `スタンプ${n.stamps}個と豆知識${n.facts}個が戻りました` : '控えの中身は、もう全部入っています';
  }
  draw();
  document.getElementById('qzTold')?.focus({ preventScroll: true });
}
function keeper(rec) {
  const pick = h('input', { type: 'file', accept: '.json,application/json', hidden: true, 'aria-label': '控えのファイル' });
  pick.addEventListener('change', () => { if (pick.files[0]) returnRecord(pick.files[0]); });
  return h('section', { class: 'card qz-card qz-r-keep' }, h('h2', { class: 'links-h' }, '記録の控え'),
    h('p', { class: 'qz-small' }, 'スマホをかえるときや、記録が消えたときに戻せます'),
    h('div', { class: 'qz-row' }, btn('控えを保存', 'qz-sub', keepRecord, { disabled: !rec.days.length }), btn('控えから戻す', 'qz-sub', () => pick.click())), pick,
    told && h('p', { class: 'qz-told', id: 'qzTold', tabindex: '-1', role: 'status' }, told));
}

function viewKiroku(rec) {
  const t = totals(rec, data.questions), n = rec.days.length;
  const got = rec.titles.map(x => data.titles.find(y => y.id === x.id)).filter(Boolean);
  const num = (label, v) => h('div', {}, h('dt', {}, label), h('dd', {}, String(v)));
  return h('div', { class: 'qz-room' },
    h('section', { class: 'card qz-card qz-r-num' }, h('dl', { class: 'qz-nums' }, num('累計正解', t.right), num('ノーヒント正解', t.clean), num('難問の正解', t.hard))),
    h('section', { class: 'card qz-card qz-r-stamp' }, h('h2', { class: 'links-h' }, 'スタンプ'), h('p', { class: 'qz-count' }, h('b', {}, String(n)), h('span', {}, '個')), months(rec),
      h('ul', { class: 'qz-marks', 'aria-label': '記念の刻印' }, MARKS.map(m => h('li', { class: n >= m ? 'on' : '' }, h('b', {}, String(m)), h('span', { class: 'vh' }, n >= m ? '刻印ずみ' : 'これから'))))),
    h('section', { class: 'card qz-card qz-r-title' }, h('h2', { class: 'links-h' }, 'テゲサポ称号'), toTitle(rec),
      got.length > 0 && h('ul', { class: 'qz-titles' }, got.map(x => h('li', {}, titleName(x))))),
    keeper(rec));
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
function go(v) { view = v; failed = false; told = ''; monthAt = 0; if (v === 'today') start(); draw(true); }
/** 描き直す。focus＝画面が変わったので、上まで戻して見出しに注目を置く */
function draw(focus) {
  const rec = load(), need = missing(rec);
  if (need.length && !failed) readAll(need).then(() => draw(focus), () => { failed = true; draw(); });
  app.replaceChildren(
    h('div', { class: 'qz-tabs', role: 'group', 'aria-label': 'クイズの画面' }, TABS.map(([v, l]) => h('button', { type: 'button', 'aria-pressed': String(v === view), on: () => go(v) }, l))),
    ...(need.length ? [waiting()] : [{ today: viewToday, zukan: viewZukan, kiroku: viewKiroku }[view](rec)].flat(3).filter(Boolean)),
    h('p', { class: 'qz-small qz-keep' }, '記録はこのスマホの中だけに残ります'),
    ...(TEST ? [testTools(rec)] : []));
  if (!focus || need.length) return;
  const say = document.getElementById('qzSay');
  // 答えたときは、画面を動かさない（結果は、押したボタンの場所に出る）
  if (say && note) say.focus({ preventScroll: true });
  // 次の問題・別の画面へ進んだときだけ、上が隠れていたら戻す
  else if (app.getBoundingClientRect().top < 0) app.scrollIntoView();
}

start(); draw();
for (const m of [WIDE, PHONE]) m.addEventListener('change', () => { zk.open = ''; draw(); });
// 英語に切りかわったら、問題の文も入れかえる
new MutationObserver(() => draw()).observe(root, { attributes: true, attributeFilter: ['lang'] });
// 日付が変わってから戻ってきたら、新しい問題にする（答えを選んでいる途中は、そのまま）
document.addEventListener('visibilitychange', () => { if (!document.hidden && today(TEST) !== day && !(ui.pick >= 0 && !note)) { start(); draw(); } });
