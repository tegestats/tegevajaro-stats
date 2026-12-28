// おすすめスポットの地図（src/components/SpotMap.astro）の動き
// ・指1本（マウス）で動かす、指2本で拡大縮小。パソコンはトラックパッドのピンチ（ctrl＋ホイール）でも。＋・−・全体のボタン
// ・ピンや文字は、拡大縮小しても画面の上で同じ大きさ（倍率 k をかけ直す）
// ・ピンを押すと、地図の下に名前・ジャンル・スタジアムからの距離と「くわしく見る」「Googleマップ」。くわしく見る→リストのそのスポットを開く
// ・検索・ジャンルで隠れたスポットは、地図のピンも隠す（spots.astro の draw が document に 'spotfilter' を出す）
export function initSpotMap() {
  const root = document.getElementById('smap');
  const svg = document.getElementById('smapSvg');
  if (!root || !svg) return;
  const box = svg.parentElement;
  const W = Number(root.dataset.w),
    H = Number(root.dataset.h);
  const fit = (root.dataset.fit || '').split(' ').map(Number);
  const marks = [...svg.querySelectorAll('.smap-k')];
  const names = svg.querySelector('.smap-names');
  // 寄ったときの町名（下の drawTowns）
  const townsG = svg.querySelector('.smap-towns');
  const TA = 1.1,
    FS = 10.5,
    MAXN = 140;
  let towns = null,
    loading = false,
    tq = 0;
  let cur = null; // 押されているピン（吹き出しを出しているもの）
  // 見ている範囲：中心 (cx, cy) と、画面 1px あたりの地図の大きさ s（地図の 1 = 約100m）
  let cx = 0,
    cy = 0,
    s = 1,
    pw = 1,
    ph = 1;
  const sMin = 0.06; // いちばん寄ったとき（1px ≒ 6m）
  const sMax = () => Math.max(W / pw, H / ph) * 1.05; // いちばん引いたとき（県全体）
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const draw = () => {
    s = clamp(s, sMin, sMax());
    cx = clamp(cx, 0, W);
    cy = clamp(cy, 0, H);
    const vw = pw * s,
      vh = ph * s;
    svg.setAttribute(
      'viewBox',
      `${(cx - vw / 2).toFixed(1)} ${(cy - vh / 2).toFixed(1)} ${vw.toFixed(1)} ${vh.toFixed(1)}`,
    );
    // 選ばれているピンは少し大きく
    for (const m of marks)
      m.setAttribute(
        'transform',
        `translate(${m.dataset.x} ${m.dataset.y}) scale(${(s * (m.classList.contains('on') ? 1.35 : 1)).toFixed(3)})`,
      );
    names?.setAttribute('font-size', (11 * s).toFixed(2));
    names?.setAttribute('stroke-width', (3 * s).toFixed(2));
    place();
    queueTowns();
  };
  // ---- 寄ったときの町名 ----
  // s が TA より小さい（寄っている）と大字・町の名前を出す（「〇丁目」は出さない）。重なる名前は出さない（画面の真ん中に近いものから）
  function queueTowns() {
    if (!tq)
      tq = requestAnimationFrame(() => {
        tq = 0;
        drawTowns();
      });
  }
  function drawTowns() {
    if (!townsG) return;
    if (s > TA) {
      townsG.textContent = '';
      return;
    }
    if (!towns) {
      if (!loading && root.dataset.towns) {
        loading = true;
        fetch(root.dataset.towns)
          .then(r => r.json())
          .then(d => {
            towns = d;
            drawTowns();
          })
          .catch(() => {});
      }
      return;
    }
    const vx = cx - (pw * s) / 2,
      vy = cy - (ph * s) / 2;
    const toPx = (x, y) => [(x - vx) / s, (y - vy) / s];
    const cand = towns.a
      .map(t => {
        const [px, py] = toPx(t[1], t[2]);
        return { t, px, py, d: (px - pw / 2) ** 2 + (py - ph / 2) ** 2 };
      })
      .filter(o => o.px > -20 && o.px < pw + 20 && o.py > -10 && o.py < ph + 10)
      .sort((a, b) => a.d - b.d);
    // 市町村名の場所は先にとっておく（重ねない）
    const boxes = [];
    for (const n of names?.querySelectorAll('text') || []) {
      const [px, py] = toPx(Number(n.getAttribute('x')), Number(n.getAttribute('y')));
      const w = (n.textContent || '').length * 11 + 6;
      boxes.push([px - w / 2, py - 9, px + w / 2, py + 9]);
    }
    const hit = b => boxes.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]);
    const frag = document.createDocumentFragment();
    let n = 0;
    for (const o of cand) {
      if (n >= MAXN) break;
      const w = o.t[0].length * FS + 6,
        b = [o.px - w / 2, o.py - FS / 2 - 3, o.px + w / 2, o.py + FS / 2 + 3];
      if (hit(b)) continue;
      boxes.push(b);
      const el = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      el.setAttribute('x', o.t[1]);
      el.setAttribute('y', o.t[2]);
      el.textContent = o.t[0];
      frag.appendChild(el);
      n++;
    }
    townsG.textContent = '';
    townsG.setAttribute('font-size', (FS * s).toFixed(2));
    townsG.setAttribute('stroke-width', (2.6 * s).toFixed(2));
    townsG.appendChild(frag);
  }
  const size = () => {
    const r = box.getBoundingClientRect();
    pw = Math.max(1, r.width);
    ph = Math.max(1, r.height);
  };
  // 全体：スポットとスタジアムがすべて入るように。ピンは地点の上に伸びるので、上の余白を広めにとる（画面の px で）
  const showAll = () => {
    size();
    const T = 44,
      X = 30;
    // スマホの Google マップふうの並びでは、下の一覧のシートに隠れない高さに収める
    const sheet = root.closest('.gmap')?.querySelector('.gm-side');
    const cover =
      sheet && getComputedStyle(sheet).position === 'absolute'
        ? Math.max(0, box.getBoundingClientRect().bottom - sheet.getBoundingClientRect().top)
        : 0;
    const B = 18 + cover;
    s = Math.max((fit[2] - fit[0]) / Math.max(1, pw - X * 2), (fit[3] - fit[1]) / Math.max(1, ph - T - B));
    cx = (fit[0] + fit[2]) / 2;
    cy = (fit[1] + fit[3]) / 2 - ((T - B) / 2) * s;
    draw();
  };
  // 画面の点 (px, py) を動かさずに倍率を変える
  const zoomAt = (f, px, py) => {
    const r = box.getBoundingClientRect();
    const ox = px - r.left - pw / 2,
      oy = py - r.top - ph / 2;
    const mx = cx + ox * s,
      my = cy + oy * s;
    s = clamp(s / f, sMin, sMax());
    cx = mx - ox * s;
    cy = my - oy * s;
    draw();
  };
  showAll();
  new ResizeObserver(() => {
    const oldW = pw;
    size();
    if (Math.abs(oldW - pw) > 1) draw();
  }).observe(box);

  // ---- 動かす・拡大縮小（ポインター） ----
  const pts = new Map();
  let moved = 0,
    pinch = 0,
    downMark = null;
  svg.addEventListener('pointerdown', e => {
    if (pts.size === 0) downMark = e.target.closest('.smap-k');
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    svg.setPointerCapture?.(e.pointerId);
    if (pts.size === 1) moved = 0;
    if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      pinch = Math.hypot(a.x - b.x, a.y - b.y);
    }
  });
  svg.addEventListener('pointermove', e => {
    const p = pts.get(e.pointerId);
    if (!p) return;
    if (pts.size === 1) {
      const dx = e.clientX - p.x,
        dy = e.clientY - p.y;
      moved += Math.abs(dx) + Math.abs(dy);
      cx -= dx * s;
      cy -= dy * s;
      draw();
    } else if (pts.size === 2) {
      p.x = e.clientX;
      p.y = e.clientY;
      const [a, b] = [...pts.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch > 0) zoomAt(d / pinch, (a.x + b.x) / 2, (a.y + b.y) / 2);
      pinch = d;
      moved += 10;
      return;
    }
    p.x = e.clientX;
    p.y = e.clientY;
  });
  const up = e => {
    pts.delete(e.pointerId);
    if (pts.size < 2) pinch = 0;
  };
  svg.addEventListener('pointerup', up);
  svg.addEventListener('pointercancel', up);
  // パソコン：トラックパッドのピンチ・ctrl＋ホイールで拡大縮小（ふつうのホイールはページをスクロール）
  svg.addEventListener(
    'wheel',
    e => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      zoomAt(Math.exp(-e.deltaY / 200), e.clientX, e.clientY);
    },
    { passive: false },
  );
  root.querySelector('.smap-tools')?.addEventListener('click', e => {
    const b = e.target.closest('button[data-z]');
    if (!b) return;
    const r = box.getBoundingClientRect();
    if (b.dataset.z === 'all') showAll();
    else {
      // ピンを選んでいるときは、そのピンを真ん中にして拡大縮小する
      if (cur && b.dataset.z === 'in') {
        cx = Number(cur.dataset.x);
        cy = Number(cur.dataset.y) - 10 * s;
      }
      zoomAt(b.dataset.z === 'in' ? 1.8 : 1 / 1.8, r.left + pw / 2, r.top + ph / 2);
    }
  });

  // ---- ピンを押す ----
  const pick = document.getElementById('smapPick');
  // 吹き出しをピンのそばに置く（ピンの上。上に入らないときはピンの下）。地図の箱からはみ出さないように
  function place() {
    const pick = document.getElementById('smapPick');
    if (!cur || !pick || pick.hidden) return;
    const b = box.getBoundingClientRect(),
      r = cur.getBoundingClientRect();
    const px = r.left + r.width / 2 - b.left,
      top = r.top - b.top,
      bottom = r.bottom - b.top;
    const w = pick.offsetWidth,
      h = pick.offsetHeight,
      M = 8;
    const x = Math.min(Math.max(M, px - w / 2), b.width - w - M);
    const above = top - h - 8;
    const y = above >= M ? above : Math.min(bottom + 8, b.height - h - M);
    pick.style.left = `${Math.round(x)}px`;
    pick.style.top = `${Math.round(Math.max(M, y))}px`;
    pick.classList.toggle('below', above < M);
  }
  const pn = document.getElementById('smapPickN'),
    pm = document.getElementById('smapPickM');
  const more = document.getElementById('smapMore'),
    gbox = document.getElementById('smapG');
  // 「くわしく見る」：リストのそのスポットを開いて、そこまで動かす（文字はページに書いておく。英語表示でも訳されるように）
  // Google マップふうの並び（.gmap の中）では、横（スマホは下）からすべり出る「くわしい情報」を開く（spots.astro）
  const inGmap = !!root.closest('.gmap');
  more.addEventListener('click', () => {
    const li = cur?.dataset.id ? liOf(cur.dataset.id) : null;
    if (!li) return;
    if (inGmap) {
      document.dispatchEvent(new CustomEvent('spotdetail', { detail: { id: cur.dataset.id } }));
      return;
    }
    li.querySelector('details')?.setAttribute('open', '');
    li.scrollIntoView({
      block: 'center',
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    });
    li.classList.remove('smap-flash');
    void li.offsetWidth;
    li.classList.add('smap-flash');
  });
  const liOf = id => document.getElementById(`spot-${id}`);
  // popup=false：吹き出しは出さず、ピンを目立たせるだけ（くわしい情報を横に出しているとき）
  const select = (m, popup = true) => {
    cur?.classList.remove('on');
    cur = m;
    document.dispatchEvent(new CustomEvent('spotpick', { detail: { id: m?.dataset.id || '' } }));
    if (!m) {
      pick.hidden = true;
      draw();
      return;
    }
    m.classList.add('on');
    m.parentNode.appendChild(m); // いちばん上に描く
    draw();
    gbox.textContent = '';
    if (m.hasAttribute('data-stadium')) {
      pn.textContent = m.getAttribute('aria-label') || '';
      pm.textContent = '';
      more.hidden = true;
    } else {
      more.hidden = false;
      const li = liOf(m.dataset.id);
      // 名前・距離はリストの表示から写す（英語表示のときは訳された文になる）
      pn.textContent = li?.querySelector('.spot-name')?.textContent?.trim() || m.getAttribute('aria-label') || '';
      // ジャンルはジャンルのボタンの文字（英語表示なら訳された文字）
      const genre = li?.dataset.genre
        ? document
            .querySelector(`#genreSeg button[data-genre="${CSS.escape(li.dataset.genre)}"]`)
            ?.textContent?.trim() || li.dataset.genre
        : '';
      pm.textContent = [genre, li?.querySelector('.spot-km')?.getAttribute('aria-label') || '']
        .filter(Boolean)
        .join('・');
      const g = li?.querySelector('a.spot-btn[href^="https://www.google.com/maps/"]');
      if (g) gbox.appendChild(g.cloneNode(true));
    }
    pick.hidden = !popup;
    place();
  };
  // 一覧から選んだとき：そのピンが見えるように地図を動かし（遠いときは少し寄る）、目立たせる
  document.addEventListener('spotfocus', e => {
    const id = e.detail?.id;
    if (!id) {
      select(null);
      return;
    }
    const m = marks.find(x => x.dataset.id === id);
    if (!m) return;
    size();
    s = Math.min(s, 0.45);
    cx = Number(m.dataset.x);
    cy = Number(m.dataset.y) - 6 * s;
    // スマホの一覧が地図の下に重なっているときは、ピンを見えているところ（上の方）に
    const sheet = root.closest('.gmap')?.querySelector('.gm-side');
    if (sheet && getComputedStyle(sheet).position === 'absolute') {
      const cover = Math.max(0, box.getBoundingClientRect().bottom - sheet.getBoundingClientRect().top);
      cy += (cover / 2) * s;
    }
    draw();
    select(m, e.detail.popup !== false);
  });
  document.getElementById('smapX')?.addEventListener('click', () => select(null));
  addEventListener('keydown', e => {
    if (e.key === 'Escape' && cur) select(null);
  });
  svg.addEventListener('click', e => {
    if (moved > 8) return; // 動かしただけのときは選ばない
    // 押した場所はポインターを捕まえる前の要素で見る（捕まえると click は地図全体に届くため）
    const m = downMark || e.target.closest('.smap-k');
    downMark = null;
    select(m && m !== cur ? m : null);
  });
  svg.addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const m = e.target.closest('.smap-k');
    if (!m) return;
    e.preventDefault();
    select(m === cur ? null : m);
  });

  // ---- 検索・ジャンルで隠れたスポットは、ピンも隠す ----
  document.addEventListener('spotfilter', () => {
    for (const m of marks) {
      if (!m.dataset.id) continue;
      const hide = !!liOf(m.dataset.id)?.hidden;
      m.classList.toggle('off', hide);
      if (hide && m === cur) select(null);
    }
  });
}
