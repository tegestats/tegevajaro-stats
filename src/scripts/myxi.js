// スタメン予想（予想のページ /yosou/ の上）の動き
// - ピッチの丸を押す → 選手の一覧（ダイアログ）。選ぶとその枠に入る。ほかの枠にいる人を選ぶと入れかえ
// - はじめは前節のスタメン・サブが入っている（入れ替えるだけで作れる）
// - 控えは任意（9人まで）
// - 作ったスタメンはこのブラウザに保存する（ポストのリンクはページの URL だけ。スタメンは画像と文で伝わる）
// - 11人そろったら、画像（canvas で作る）つきでポスト・画像だけ保存ができる
import {
  FORMATIONS,
  BENCH_MAX,
  GROUPS,
  slotsOf,
  refit,
  decodeHash,
  postLines,
  formLabel,
  defaultPos,
  clampPos,
  titleOf,
} from '../lib/myxi.js';
import { flatPost, POS_COLOR } from '../lib/util.js';
import { touch } from './postimage.js';

const KEY = 'tg:myxi';
const load = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || 'null');
  } catch {
    return null;
  }
};
const store = st => {
  try {
    localStorage.setItem(KEY, JSON.stringify(st));
  } catch {
    /* 保存できなくても使える */
  }
};
const esc = s =>
  String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function initMyXi() {
  const dataEl = document.getElementById('xiData');
  if (!dataEl) return;
  const D = JSON.parse(dataEl.textContent);
  const $ = id => document.getElementById(id);
  const byName = new Map(D.players.map(p => [p.name, p]));
  const nameOf = new Map(D.players.map(p => [String(Number(p.no)), p.name]));
  // 予想するのは次節だけ（相手は次節の相手で固定）。保存した予想が前の節のものなら使わない
  const OPP = D.next ? D.next.opp : '',
    ROUND = D.next ? String(D.next.round) : '';
  const valid = st => st && FORMATIONS.some(f => f.id === st.f);
  const clean = st => {
    // 今季いない選手・同じ人の重複は外す
    const seen = new Set();
    const ok = n => n && byName.has(n) && !seen.has(n) && seen.add(n);
    const xi = slotsOf(st.f).map((_, i) => (ok(st.xi?.[i]) ? st.xi[i] : null));
    const bench = (st.bench || []).filter(ok).slice(0, BENCH_MAX);
    // 動かした位置（なければ null＝はじめの位置）
    const pos = xi.map((_, i) => {
      const p = st.pos?.[i];
      return Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) ? clampPos(p) : null;
    });
    return { f: st.f, xi, cap: xi.includes(st.cap) ? st.cap : null, bench, pos, opp: OPP, round: ROUND };
  };
  const empty = f => ({
    f,
    xi: slotsOf(f).map(() => null),
    cap: null,
    bench: [],
    pos: slotsOf(f).map(() => null),
    opp: OPP,
    round: ROUND,
  });
  const posOf = i => st.pos[i] || defaultPos(st.f)[i];
  const defF = D.last ? D.last.f : '4-4-2';

  // 前節のスタメン・サブ（はじめから入れておき、入れ替えるだけで作れるように）
  const fromLast = () =>
    D.last
      ? clean({ f: D.last.f, xi: D.last.xi, cap: D.last.cap || null, bench: D.last.bench || [], pos: [] })
      : empty(defF);
  // はじめの状態：リンク（#）＞ このブラウザに保存したもの ＞ 前節のスタメン・サブ
  const saved = load();
  // 保存したものでも、だれも入っていなければ前節のスタメンから
  const savedOk = valid(saved) && String(saved.round || '') === ROUND && (saved.xi || []).some(Boolean);
  // st：いまのスタメン { f：形, xi：11人の名前, cap：キャプテン, bench：サブ, pos：動かした位置（%）か null }
  let st = savedOk ? clean(saved) : fromLast();
  let mine = null; // リンクのスタメンを開いたとき、自分が作っていたもの
  // 前に出したポストのリンク（# のうしろにスタメンが入っている）も開けるように残している。いまのリンクには入れない
  const fromHash = decodeHash(location.hash, nameOf);
  if (fromHash) {
    const h = clean({ ...fromHash, cap: fromHash.c >= 0 ? fromHash.xi[fromHash.c] : null });
    if (savedOk && JSON.stringify(clean(saved)) !== JSON.stringify(h) && clean(saved).xi.some(Boolean))
      mine = clean(saved);
    st = h;
  }

  const lib = () => ({
    f: st.f,
    xi: st.xi,
    c: st.cap ? st.xi.indexOf(st.cap) : -1,
    bench: st.bench,
    pos: st.pos,
    opp: st.opp,
    oppFull: D.next ? D.next.full : '',
    round: ROUND,
  });
  const shareUrl = () => `${location.origin}${location.pathname}`; // ポストのリンクは短く（予想のページだけ）
  const filled = () => st.xi.filter(Boolean).length;

  // ---- 表示 ----
  const pitch = $('xiPitch');
  const pitchLines = pitch.innerHTML;
  // 控えは GK・DF・MF・FW の順（同じポジションは背番号順）。D.players がその並び
  const order = new Map(D.players.map((p, i) => [p.name, i]));
  function render() {
    st.bench.sort((a, b) => order.get(a) - order.get(b));
    const slots = slotsOf(st.f);
    pitch.innerHTML =
      pitchLines +
      `<span class="lu-form">${esc(formLabel(st.f))}</span>` +
      (D.next ? `<span class="xi-vs">vs ${esc(D.next.full)}</span>` : '') +
      slots
        .map((s, i) => {
          const n = st.xi[i];
          const p = n && byName.get(n);
          const lab = p
            ? `${s.role}：${n}（背番号${p.no}）${st.cap === n ? '・キャプテン' : ''}`
            : `${s.role}：空き。押して選手を選ぶ`;
          return (
            `<button type="button" class="xi-slot g-${s.group}${p ? '' : ' empty'}" data-i="${i}" aria-label="${esc(lab)}">` +
            `<span class="xi-shirt">${p ? `<img src="${esc(`${D.chars}numbers-s/${p.no}.png`)}" alt="" width="64" height="64" draggable="false" />` : '<span class="xi-plus" aria-hidden="true">+</span>'}${st.cap === n && p ? '<span class="xi-c" aria-hidden="true">C</span>' : ''}</span>` +
            `<span class="xi-nm">${p ? nameHtml(n) : esc(s.role)}</span></button>`
          );
        })
        .join('');
    // 位置は CSSOM で置く（style 属性は CSP で使わない）
    pitch.querySelectorAll('.xi-slot').forEach(el => place(el, posOf(Number(el.dataset.i))));
    fitNames();
    $('xiReset').hidden = !st.pos.some(Boolean);
    $('xiClearXi').hidden = !st.xi.some(Boolean);
    $('xiClearB').hidden = !st.bench.length;
    $('xiBench').innerHTML =
      st.bench
        .map((n, k) => {
          const p = byName.get(n);
          return `<li><button type="button" class="xi-bc" data-k="${k}" aria-label="${esc(`サブ：${n}（背番号${p.no}）。押してサブを選びなおす`)}"><span class="xi-pno g-${p.pos}">${esc(p.no)}</span>${esc(n)}</button></li>`;
        })
        .join('') +
      `<li><button type="button" class="xi-bc add" data-k="new">${st.bench.length ? 'サブを選びなおす' : `＋ サブを選ぶ（${BENCH_MAX}人まで）`}</button></li>`;
    document
      .querySelectorAll('.xi-forms [data-f]')
      .forEach(b => b.setAttribute('aria-pressed', String(b.dataset.f === st.f)));
    $('xiFSel').value = st.f;
    const left = 11 - filled();
    $('xiLeft').textContent = left
      ? `あと${left}人でスタメンがそろいます`
      : `11人そろいました！${st.cap ? '' : '（キャプテンも選べます）'}`;
    const post = $('xiPost');
    post.setAttribute('aria-disabled', String(!!left));
    $('xiSave').disabled = !!left;
    post.href =
      'https://twitter.com/intent/tweet?' +
      new URLSearchParams({ text: flatPost(postLines(lib(), D.hashtags)), url: shareUrl() }).toString();
    $('xiShared').hidden = !mine;
    // このブラウザに保存
    if (!mine) store(st);
  }

  // フルネームは姓と名で分ける（入らないときだけ2行に。名の中では折り返さない。fitNames）
  const nameHtml = n => {
    const k = n.indexOf(' ');
    return k < 0
      ? esc(n)
      : `<span class="nw">${esc(n.slice(0, k))}</span> <span class="nw">${esc(n.slice(k + 1))}</span>`;
  };
  // 名前の札を、となりの選手にかからない幅に収める（2行にすると下の選手にかかるので、まずは1行のまま字を少し小さく）
  // 1行で入らない → 字を小さく（8.5px まで）→ それでも入らなければ姓／名の2行 → まだ入らなければ字を小さく
  function fitNames() {
    const W = pitch.clientWidth;
    if (!W) return;
    const slots = slotsOf(st.f);
    const MIN1 = 8.5,
      MIN2 = 8.5;
    pitch.querySelectorAll('.xi-slot:not(.empty) .xi-nm').forEach(el => {
      const s = slots[Number(el.closest('.xi-slot').dataset.i)];
      const max = W * Math.min(1 / (s.n + 1) - 0.015, 0.38); // となりの枠との間隔まで（1人の行は広め）
      el.style.fontSize = '';
      el.classList.remove('two');
      if (el.scrollWidth <= max) return;
      const fs = parseFloat(getComputedStyle(el).fontSize);
      const shrink = () => Math.floor(((fs * max) / el.scrollWidth) * 10) / 10;
      const one = shrink();
      if (one >= MIN1) {
        el.style.fontSize = `${one}px`;
        return;
      }
      el.classList.add('two');
      if (el.scrollWidth > max) el.style.fontSize = `${Math.max(MIN2, shrink())}px`;
    });
  }
  let fitT = 0;
  window.addEventListener('resize', () => {
    clearTimeout(fitT);
    fitT = setTimeout(fitNames, 100);
  });
  function place(el, [x, y]) {
    el.style.left = `${x}%`;
    el.style.top = `${y}%`;
  }

  // ---- 位置の微調整：丸をドラッグ（マウス・指どちらも）。矢印キーでも動かせる ----
  let drag = null,
    suppress = false;
  pitch.addEventListener('pointerdown', e => {
    const el = e.target.closest('.xi-slot');
    if (!el || e.button > 0) return;
    drag = { el, i: Number(el.dataset.i), x0: e.clientX, y0: e.clientY, moved: false, pid: e.pointerId };
  });
  pitch.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.pid) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 6) return;
    if (!drag.moved) {
      drag.moved = true;
      drag.el.setPointerCapture(e.pointerId);
      drag.el.classList.add('dragging');
    }
    const r = pitch.getBoundingClientRect();
    drag.p = clampPos([((e.clientX - r.left) / r.width) * 100, ((e.clientY - r.top) / r.height) * 100]);
    place(drag.el, drag.p);
  });
  const endDrag = e => {
    if (!drag || e.pointerId !== drag.pid) return;
    const d = drag;
    drag = null;
    if (!d.moved) return;
    d.el.classList.remove('dragging');
    suppress = true;
    setTimeout(() => {
      suppress = false;
    }, 0); // ドラッグのあとの click では選手の一覧を開かない
    if (d.p) {
      st.pos[d.i] = d.p;
      render();
    }
  };
  pitch.addEventListener('pointerup', endDrag);
  pitch.addEventListener('pointercancel', endDrag);
  pitch.addEventListener('keydown', e => {
    const el = e.target.closest('.xi-slot');
    const k = { ArrowLeft: [-2, 0], ArrowRight: [2, 0], ArrowUp: [0, -2], ArrowDown: [0, 2] }[e.key];
    if (!el || !k) return;
    e.preventDefault();
    const i = Number(el.dataset.i),
      [x, y] = posOf(i);
    st.pos[i] = clampPos([x + k[0], y + k[1]]);
    render();
    pitch.querySelector(`.xi-slot[data-i="${i}"]`)?.focus();
  });

  // ---- 選手を選ぶ ----
  const dlg = $('xiPick');
  let target = null; // { kind: 'xi', i }（1枠を選ぶ）か { kind: 'bench', focus }（サブをまとめて選ぶ。focus は選びなおしに押したサブの人）
  let filter = '';
  function listPlayers() {
    const slots = slotsOf(st.f);
    const multi = target.kind === 'bench',
      full = st.bench.length >= BENCH_MAX;
    if (multi) $('xiPickH').textContent = `サブを選ぶ（${st.bench.length}/${BENCH_MAX}人）`;
    $('xiPickNote').hidden = !(multi && full);
    if (multi && full)
      $('xiPickNote').textContent =
        `9人そろっています。ほかの人を押すと、${target.focus && st.bench.includes(target.focus) ? `${target.focus}と` : '同じポジションのサブと'}入れかわります。`;
    $('xiPl').innerHTML =
      D.players
        .filter(p => !filter || p.pos === filter)
        .map(p => {
          const xi = st.xi.indexOf(p.name),
            bn = st.bench.indexOf(p.name);
          const here = !multi && xi === target.i;
          // サブをまとめて選ぶとき：押すたびに入れる／外す。9人そろっていても、ほかの人を押すと入れかわる。スタメンの人は選べない
          const on = multi && bn >= 0;
          const off = multi && xi >= 0;
          // 状態で枠を色分け：この枠に入っている人（here）・スタメン（st）・サブ（sub）。右上にも文字で
          const kind = here ? 'here' : on ? 'on' : xi >= 0 ? 'st' : bn >= 0 ? 'sub' : '';
          const where = here
            ? `いまの${slots[target.i].role}`
            : on
              ? '✓ サブ'
              : xi >= 0
                ? `スタメン ${slots[xi].role}`
                : bn >= 0
                  ? 'サブ'
                  : '';
          const stat = `${p.apps}試合${p.goals ? ` ${p.goals}点` : ''}`;
          return (
            `<li><button type="button" class="xi-p${kind ? ` is-${kind}` : ''}" data-name="${esc(p.name)}"${multi ? ` aria-pressed="${on}"` : ''}${off || here ? ' disabled' : ''}>` +
            `<span class="xi-pno g-${p.pos}">${esc(p.no)}</span><span class="xi-pn">${esc(p.name)}</span>` +
            `<span class="xi-ps">${where ? `<b class="xi-where">${esc(where)}</b>` : ''}${p.cs ? `<span>${stat}</span><span>クリーンシート${p.cs}</span>` : stat}</span></button></li>`
          );
        })
        .join('') || '<li class="xi-none">この条件の選手はいません</li>';
    document
      .querySelectorAll('.xi-pf [data-g]')
      .forEach(b => b.setAttribute('aria-pressed', String(b.dataset.g === filter)));
  }
  function openPick(t) {
    target = t;
    const slots = slotsOf(st.f);
    const cur = t.kind === 'xi' ? st.xi[t.i] : null;
    // 1枠：その枠のポジション。サブの選びなおし：押したサブの人のポジション（GK・DF・MF・FW）から
    filter = t.kind === 'xi' ? slots[t.i].group : t.focus ? byName.get(t.focus).pos : '';
    $('xiPickH').textContent = t.kind === 'xi' ? `${slots[t.i].role}を選ぶ` : '';
    $('xiPickX').textContent = t.kind === 'xi' ? '閉じる' : '決定';
    $('xiPickFoot').hidden = !cur;
    $('xiCap').setAttribute('aria-pressed', String(!!cur && st.cap === cur));
    $('xiCap').textContent = cur && st.cap === cur ? 'キャプテンをやめる' : 'キャプテンにする';
    listPlayers();
    dlg.showModal();
  }
  function choose(name) {
    const xi = st.xi.indexOf(name),
      bn = st.bench.indexOf(name);
    if (target.kind === 'bench') {
      // サブ：押すたびに入れる／外す（開いたまま続けて選べる）
      if (bn >= 0) {
        st.bench.splice(bn, 1);
        if (target.focus === name) target.focus = null;
      } else if (xi < 0 && st.bench.length < BENCH_MAX) st.bench.push(name);
      else if (xi < 0) {
        // 9人そろっているとき：選びなおしに押したサブの人 → 同じポジションのサブ → いちばん後ろのサブ、の順に1人と入れかえる
        const pos = byName.get(name).pos;
        const out =
          target.focus && st.bench.includes(target.focus)
            ? target.focus
            : [...st.bench].reverse().find(n => byName.get(n).pos === pos) || st.bench[st.bench.length - 1];
        st.bench[st.bench.indexOf(out)] = name;
        target.focus = name;
      }
      render();
      listPlayers();
      return;
    }
    const old = st.xi[target.i];
    if (xi >= 0) {
      st.xi[xi] = old;
      st.xi[target.i] = name;
    } // スタメンどうしで入れかえ
    else if (bn >= 0) {
      if (old) st.bench[bn] = old;
      else st.bench.splice(bn, 1);
      st.xi[target.i] = name;
    } // 控えと入れかえ
    else st.xi[target.i] = name;
    if (st.cap && !st.xi.includes(st.cap)) st.cap = null;
    dlg.close();
    render();
  }

  // ---- 画像 ----
  const TURF = ['#DCEFC2', '#C9E5A6', '#B8D98F']; // 芝の薄い縞・濃い縞・ふち
  // シャツの色（ポジションの色を薄くしたもの。線と背番号が読めるように）。CSS の --gt と同じ
  const SHIRT = { GK: '#F2E3B3', DF: '#C9DAF3', MF: '#C6E6D1', FW: '#DCCDF0' };
  const loadImg = src =>
    new Promise((ok, ng) => {
      const im = new Image();
      im.onload = () => ok(im);
      im.onerror = ng;
      im.src = src;
    });
  // ポスト用の画像を描く。ページの CSS は使えないので、色と寸法（px）はここに直接書く
  async function drawImage() {
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    const W = 1080,
      H = 1350;
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const g = cv.getContext('2d');
    const FONT = getComputedStyle(document.body).fontFamily;
    const font = (w, px) => `${w} ${px}px ${FONT}`;
    const FG = '#231A20',
      MUTED = '#6E6068',
      DEEP = '#E62E8B',
      INK = '#E62E8B';
    const rr = (x, y, w, h, r) => {
      g.beginPath();
      g.roundRect(x, y, w, h, r);
    };
    g.fillStyle = '#fff';
    g.fillRect(0, 0, W, H);
    // 見出し
    g.textBaseline = 'alphabetic';
    g.textAlign = 'left';
    const fl = formLabel(st.f);
    g.font = font(800, 30);
    const fw = g.measureText(fl).width + 40;
    // 見出し：上に「スタメン予想」、大きく「vs 次節の相手」（長いクラブ名は字を小さく）、下に節・日時
    g.fillStyle = INK;
    g.font = font(800, 24);
    g.fillText('スタメン予想', 58, 60);
    const tagW = g.measureText('スタメン予想').width;
    g.fillStyle = MUTED;
    g.font = font(600, 21);
    g.fillText('テゲバジャーロ宮崎', 58 + tagW + 12, 60);
    const title = titleOf(D.next ? D.next.full : '');
    g.font = font(800, 50);
    let ts = 50;
    while (g.measureText(title).width > W - 58 - fw - 30 - 58 && ts > 32) {
      ts -= 2;
      g.font = font(800, ts);
    }
    g.fillStyle = FG;
    g.fillText(title, 56, 122);
    g.fillStyle = MUTED;
    g.font = font(600, 23);
    g.fillText(
      D.next ? `第${D.next.round}節　${D.next.when}　${D.next.ha === 'H' ? 'ホーム' : 'アウェイ'}` : '',
      58,
      162,
    );
    g.fillStyle = DEEP;
    rr(W - 58 - fw, 78, fw, 52, 26);
    g.fill();
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.font = font(800, 30);
    g.fillText(fl, W - 58 - fw / 2, 115);
    // ピッチ（自陣の半分。上がハーフウェーライン）
    const bench = st.bench.length > 0;
    // 控えの札の並び（先に決めて、ピッチの高さを残りに合わせる）
    const chips = [];
    let cx = 128,
      line = 0;
    st.bench.forEach(n => {
      g.font = font(700, 22);
      const w = 42 + g.measureText(n).width + 18;
      if (cx + w > W - 58) {
        cx = 128;
        line++;
      }
      chips.push({ n, x: cx, line, w });
      cx += w + 10;
    });
    const benchH = bench ? (line + 1) * 50 + 24 : 0;
    const PX = 58,
      PY = 190,
      PW = W - 116,
      PH = 1268 - benchH - PY;
    g.save();
    rr(PX, PY, PW, PH, 24);
    g.clip();
    // 芝の縞（ゴールラインと平行に、濃い・薄いを交互に。半面で8本）。ページの CSS と同じ色
    const SW = PH / 8;
    for (let k = 0; k < 8; k++) {
      g.fillStyle = k % 2 ? TURF[1] : TURF[0];
      g.fillRect(PX, PY + SW * k, PW, SW + 1);
    }
    g.strokeStyle = 'rgba(255,255,255,.95)';
    g.lineWidth = 5;
    g.strokeRect(PX + 2.5, PY + 2.5, PW - 5, PH - 5);
    g.beginPath();
    g.arc(PX + PW / 2, PY, PW * 0.135, 0, Math.PI);
    g.stroke();
    const paW = PW * 0.59,
      paH = PH * 0.2,
      gaW = PW * 0.27,
      gaH = PH * 0.07;
    g.strokeRect(PX + (PW - paW) / 2, PY + PH - paH, paW, paH + 5);
    g.strokeRect(PX + (PW - gaW) / 2, PY + PH - gaH, gaW, gaH + 5);
    g.beginPath();
    g.ellipse(PX + PW / 2, PY + PH - paH, PW * 0.105, PH * 0.045, 0, Math.PI, 2 * Math.PI);
    g.stroke();
    g.restore();
    g.strokeStyle = TURF[2];
    g.lineWidth = 4;
    rr(PX, PY, PW, PH, 24);
    g.stroke();
    // 選手：背番号入りのシャツ（線の絵。太い線の numbers-s のほうが背番号が読みやすい）を、ポジションの色で塗った形の上に重ねる
    const slots = slotsOf(st.f);
    const [maskImg, ...shirtImgs] = await Promise.all([
      loadImg(`${D.chars}jersey-mask-s.png`),
      ...st.xi.map(n => (n ? loadImg(`${D.chars}numbers-s/${byName.get(n).no}.png`) : null)),
    ]);
    const SH = 92; // シャツの大きさ（名前の札とのあいだに余裕を残す）
    const tinted = {};
    const tint = grp => {
      if (tinted[grp]) return tinted[grp];
      const c = document.createElement('canvas');
      c.width = c.height = SH;
      const t = c.getContext('2d');
      t.drawImage(maskImg, 0, 0, SH, SH);
      t.globalCompositeOperation = 'source-in';
      t.fillStyle = SHIRT[grp];
      t.fillRect(0, 0, SH, SH);
      return (tinted[grp] = c);
    };
    const fitText = (text, max, w, px) => {
      let s = px;
      g.font = font(w, s);
      while (g.measureText(text).width > max && s > 18) {
        s -= 2;
        g.font = font(w, s);
      }
      return s;
    };
    slots.forEach((s, i) => {
      const n = st.xi[i];
      if (!n) return;
      const p = byName.get(n);
      const [rx, ry] = posOf(i);
      const x = PX + (PW * rx) / 100,
        y = PY + (PH * ry) / 100;
      g.save();
      g.shadowColor = 'rgba(0,0,0,.18)';
      g.shadowBlur = 8;
      g.shadowOffsetY = 3;
      g.drawImage(tint(s.group), x - SH / 2, y - SH / 2, SH, SH);
      g.restore();
      if (shirtImgs[i]) g.drawImage(shirtImgs[i], x - SH / 2, y - SH / 2, SH, SH);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      if (st.cap === n) {
        // キャプテン：シャツの右上に丸い「C」
        g.fillStyle = DEEP;
        g.strokeStyle = '#fff';
        g.lineWidth = 4;
        g.beginPath();
        g.arc(x + 36, y - 32, 16, 0, 2 * Math.PI);
        g.fill();
        g.stroke();
        g.fillStyle = '#fff';
        g.font = font(800, 18);
        g.fillText('C', x + 36, y - 31);
      }
      // フルネーム。1行で 21px より小さくなるときは、姓と名の2行にする
      const label = n; // 名前はフルネーム
      const max = Math.min(PW / (s.n + 1) - 18, 220);
      let lines = [label],
        px = fitText(label, max - 22, 700, 25);
      if (px < 21 && label.includes(' ')) {
        const k = label.indexOf(' ');
        lines = [label.slice(0, k), label.slice(k + 1)];
        px = Math.min(...lines.map(t => fitText(t, max - 22, 700, 23)));
      }
      g.font = font(700, px);
      const tw = Math.min(Math.max(...lines.map(t => g.measureText(t).width)) + 24, max);
      const lh = px * 1.2,
        th = lh * lines.length + 12,
        ly = y + SH / 2 + 6;
      g.fillStyle = 'rgba(255,255,255,.94)';
      rr(x - tw / 2, ly, tw, th, lines.length > 1 ? 14 : th / 2);
      g.fill();
      g.fillStyle = FG;
      lines.forEach((t, j) => g.fillText(t, x, ly + 6 + lh * (j + 0.5) + 1));
    });
    // 控え
    g.textBaseline = 'alphabetic';
    g.textAlign = 'left';
    if (bench) {
      const by = PY + PH + 22;
      g.fillStyle = INK;
      g.font = font(800, 26);
      g.fillText('サブ', 58, by + 29);
      chips.forEach(({ n, x, line: ln, w }) => {
        const p = byName.get(n),
          label = n,
          y = by + ln * 50;
        g.fillStyle = '#fff';
        g.strokeStyle = '#E9D3DE';
        g.lineWidth = 2;
        rr(x, y, w, 40, 20);
        g.fill();
        g.stroke();
        g.fillStyle = POS_COLOR[p.pos];
        g.beginPath();
        g.arc(x + 20, y + 20, 15, 0, 2 * Math.PI);
        g.fill();
        g.fillStyle = '#fff';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.font = font(800, 16);
        g.fillText(p.no, x + 20, y + 21);
        g.fillStyle = FG;
        g.textAlign = 'left';
        g.font = font(700, 22);
        g.fillText(label, x + 42, y + 21);
        g.textBaseline = 'alphabetic';
      });
    }
    // 色の意味とサイト名
    let lx = 60;
    GROUPS.forEach(k => {
      g.fillStyle = SHIRT[k];
      g.strokeStyle = POS_COLOR[k];
      g.lineWidth = 3;
      g.beginPath();
      g.arc(lx + 9, 1308, 9, 0, 2 * Math.PI);
      g.fill();
      g.stroke();
      g.fillStyle = MUTED;
      g.font = font(700, 20);
      g.textAlign = 'left';
      g.fillText(k, lx + 24, 1315);
      lx += 24 + g.measureText(k).width + 20;
    });
    // キャプテンを選んだときは「C＝キャプテン」も
    if (st.cap) {
      g.fillStyle = DEEP;
      g.beginPath();
      g.arc(lx + 10, 1308, 10, 0, 2 * Math.PI);
      g.fill();
      g.fillStyle = '#fff';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = font(800, 13);
      g.fillText('C', lx + 10, 1309);
      g.textBaseline = 'alphabetic';
      g.textAlign = 'left';
      g.fillStyle = MUTED;
      g.font = font(700, 20);
      g.fillText('キャプテン', lx + 26, 1315);
      lx += 26 + g.measureText('キャプテン').width + 20;
    }
    // サイト名は色の意味の右の残りの幅に収める（フォントで字の幅が変わるので、はみ出すなら小さくする）
    const site = 'テゲスタ！ tegestats.com（非公式）';
    g.textAlign = 'right';
    g.fillStyle = MUTED;
    fitText(site, W - 58 - (lx + 16), 700, 21);
    g.fillText(site, W - 58, 1315);
    return new Promise((ok, ng) =>
      cv.toBlob(
        b => (b ? ok(new File([b], `myxi-${st.f}.png`, { type: 'image/png' })) : ng(new Error('png'))),
        'image/png',
      ),
    );
  }
  const download = file => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = file.name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  };
  const hint = t => {
    $('xiHint').textContent = t;
  };

  // ---- 操作 ----
  const setF = f => {
    if (!f || f === st.f) return;
    st.xi = refit(st.f, f, st.xi);
    st.f = f;
    st.pos = st.xi.map(() => null);
    render();
  };
  document.querySelector('.xi-forms').addEventListener('click', e => {
    const b = e.target.closest('[data-f]');
    if (b) setF(b.dataset.f);
  });
  $('xiFSel').addEventListener('change', e => setF(e.target.value));
  pitch.addEventListener('click', e => {
    const b = e.target.closest('.xi-slot');
    if (b && !suppress) openPick({ kind: 'xi', i: Number(b.dataset.i) });
  });
  $('xiReset').addEventListener('click', () => {
    st.pos = st.xi.map(() => null);
    render();
  });
  $('xiBench').addEventListener('click', e => {
    const b = e.target.closest('.xi-bc');
    if (!b) return;
    openPick({ kind: 'bench', focus: b.dataset.k === 'new' ? null : st.bench[Number(b.dataset.k)] || null });
  });
  $('xiPl').addEventListener('click', e => {
    const b = e.target.closest('.xi-p');
    if (b && !b.disabled) choose(b.dataset.name);
  });
  document.querySelector('.xi-pf').addEventListener('click', e => {
    const b = e.target.closest('[data-g]');
    if (b) {
      filter = b.dataset.g;
      listPlayers();
    }
  });
  $('xiPickX').addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', e => {
    if (e.target === dlg) dlg.close();
  }); // 外側を押したら閉じる
  $('xiCap').addEventListener('click', () => {
    const n = st.xi[target.i];
    st.cap = st.cap === n ? null : n;
    dlg.close();
    render();
  });
  $('xiOut').addEventListener('click', () => {
    if (st.cap === st.xi[target.i]) st.cap = null;
    st.xi[target.i] = null;
    dlg.close();
    render();
  });
  $('xiLast')?.addEventListener('click', () => {
    st = fromLast();
    mine = null;
    render();
  });
  $('xiClear').addEventListener('click', () => {
    st = empty(st.f);
    mine = null;
    render();
  });
  // スタメンだけ／サブだけ外す（形・サブ・相手はそのまま）
  $('xiClearXi').addEventListener('click', () => {
    st.xi = st.xi.map(() => null);
    st.cap = null;
    st.pos = st.xi.map(() => null);
    render();
  });
  $('xiClearB').addEventListener('click', () => {
    st.bench = [];
    render();
  });
  $('xiBack').addEventListener('click', () => {
    st = mine;
    mine = null;
    render();
  });
  $('xiSave').addEventListener('click', async () => {
    try {
      download(await drawImage());
      hint('画像を保存しました。');
    } catch {
      hint('画像を作れませんでした。');
    }
  });
  $('xiPost').addEventListener('click', async e => {
    const a = e.currentTarget;
    if (filled() < 11) {
      e.preventDefault();
      hint('11人そろうとポストできます。');
      return;
    }
    if (touch) {
      // スマホ：画像つきの共有メニュー（X を選ぶと画像と文が入る）。画像を渡せない端末は、文だけの投稿画面へ
      e.preventDefault();
      try {
        const file = await drawImage();
        const text = `${flatPost(postLines(lib(), D.hashtags))} ${shareUrl()}`;
        if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
          await navigator.share({ files: [file], text });
          return;
        }
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
      location.href = a.href;
      return;
    }
    // PC：投稿画面（文入り）を開き、画像はクリップボードへ（貼り付けで添付できる）。コピーできなければ保存
    const file = drawImage();
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': file })]);
      hint('画像をコピーしました。投稿画面で貼り付け（Ctrl+V／⌘+V）すると添付できます。');
    } catch {
      try {
        download(await file);
        hint('画像を保存しました。投稿画面で添付してください。');
      } catch {
        hint('画像を作れませんでした。');
      }
    }
  });

  render();
}
