// ページに直接書く小さなスクリプト。
// 外部ファイル（src/scripts/）では最初の表示に間に合わないものだけをここに置く（表示したあとに中身が動いて見えないように）。
//
// 直すときの注意
// ・ブラウザに渡す「文字列」なので、import は使えない。古いブラウザでも止まらないよう var と function で書く
// ・CSP は astro.config.mjs で、この文字列のハッシュだけを許可する（中身を変えればハッシュも自動で変わる）。
//   関数を書いて toString() で文字列にすると、ビルドで中身が変わってハッシュと合わなくなるので、しないこと
// ・新しく足したら、astro.config.mjs の hashes にも足す

/** 読みやすく書いたプログラムから、行頭の空白・空の行・行まるごとのコメント（//）を取りのぞく */
const inline = source => source.split('\n').map(line => line.trim()).filter(line => line && !line.startsWith('//')).join('\n');

// 小さな絵（色は中に書く）：サッカーボール（一覧の先頭へ・ページの最後のお礼・レアなハート）と、日向夏（レアなハート）
export const BALL_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#fff" stroke="#3A3236" stroke-width="1.6"/><path d="M12 7.6l4.2 3-1.6 5H9.4l-1.6-5z" fill="#3A3236"/><path d="M12 7.6V2.6M16.2 10.6l4.9-1.6M14.6 15.6l3 4.2M9.4 15.6l-3 4.2M7.8 10.6L2.9 9" fill="none" stroke="#3A3236" stroke-width="1.6"/></svg>';
export const HYUGA_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13.4" r="8.8" fill="#FFD23F" stroke="#D99A00" stroke-width="1.2"/><path d="M12 5.2c.6-3 3.4-4.4 7-3.8-.8 3.2-3.6 4.8-7 3.8z" fill="#5E9E3A"/><path d="M8.6 12.4v.1M12 16.6v.1M15.4 11.6v.1M10 18.6v.1M16 16.4v.1" fill="none" stroke="#D99A00" stroke-width="1.5" stroke-linecap="round"/></svg>';
const HEART_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21C5 15.4 2 12 2 8.1 2 5 4.4 2.8 7.2 2.8c2 0 3.8 1.1 4.8 2.9 1-1.8 2.8-2.9 4.8-2.9C19.6 2.8 22 5 22 8.1c0 3.9-3 7.3-10 12.9Z"/></svg>';

// ページの切りかえを使う宣言：global.css にもあるが、CSS の読み込みより先に最初の表示が来ると切りかえが取り消されるので、<head> の先頭にも直接書く
export const VT_STYLE = '@view-transition{navigation:auto}';

// みやざきのスポット：この端末が前に受け取った「ハートが多い順」が、ページを作った時より新しければ、表示の前にその順に並べる
// （読み込んだあとに並びが入れかわって見えないように。新しい順は表示中には動かさず、次に開いたときに使う）。ハートの数も同じく前に受け取った数を先に出す
export const SPOTS_EARLY = inline(String.raw`
  (function (list) {
    try {
      // saved：t＝受け取った時刻、o＝スポットの id をハートが多い順に並べたもの、c＝id ごとのハートの数
      var saved = JSON.parse(localStorage.getItem('tg:spotOrder') || 'null');
      if (!saved || !saved.o || !(saved.t > +list.dataset.at)) return;
      var rankOf = {};
      saved.o.forEach(function (id, i) { rankOf[id] = i; });
      // 記録にないスポット（あとから足したもの）は、元の順のまま後ろへ
      var rows = [].slice.call(list.children).map(function (li, i) {
        return { li: li, i: i, r: (li.dataset.id in rankOf) ? rankOf[li.dataset.id] : 1e9 };
      });
      rows.sort(function (a, b) { return a.r - b.r || a.i - b.i; });
      rows.forEach(function (row) { list.appendChild(row.li); });
      if (saved.c) rows.forEach(function (row) {
        var el = row.li.querySelector('[data-hn]'), n = +saved.c[row.li.dataset.id] || 0;
        if (el) el.textContent = n > 0 ? n : '';
      });
    } catch (e) {}
  })(document.currentScript.previousElementSibling);
`);

// スコア予想：表示の前に、この端末で予想ずみか・締め切りかを決めておく（読み込んだ直後に「予想前の画面」が一瞬出てずれないように）
//   前に見たみんなの予想の行数も、バーの場所の高さとして先にとっておく（--ys-rows）。前節の答え合わせを前に見ていれば、その1行の場所もとっておく（data-hl）
export const YOSOU_EARLY = inline(String.raw`
  (function (card) {
    try {
      var mine = JSON.parse(localStorage.getItem('tg:yosou:' + card.dataset.key) || 'null');
      if (mine) card.dataset.state = 'voted';
      else if (Date.now() >= Date.parse(card.dataset.kickoff)) card.dataset.state = 'closed';
      var seen = JSON.parse(localStorage.getItem('tg:yosouSeen:' + card.dataset.key) || 'null');
      if (seen && seen.scores) {
        // 上位5つ。自分の予想がその中になければ、もう1行
        var top = seen.scores.slice(0, 5), rows = top.length;
        if (mine && !top.some(function (x) { return x.gf === mine.gf && x.ga === mine.ga; })) rows++;
        card.style.setProperty('--ys-rows', rows);
      }
      var last = card.dataset.last && JSON.parse(card.dataset.last);
      if (last && localStorage.getItem('tg:yosouLast:' + last.key)) card.dataset.hl = '1';
    } catch (e) {}
  })(document.currentScript.parentElement);
`);

// 英語表示：この端末で英語を選んでいたら、訳し終わるまでページを隠し（global.css の .i18n-wait。3秒で必ず出す）、辞書を先に読み始める（src/scripts/i18n.js）
export const LANG_EARLY = inline(String.raw`
  (function () {
    try {
      if (localStorage.getItem('tg:lang') === 'en') {
        var html = document.documentElement;
        html.classList.add('i18n-wait');
        html.lang = 'en';
        window.__tgI18n = fetch('/i18n/en.json').then(function (res) { return res.json(); });
      }
    } catch (e) {}
  })();
`);

// 試合日モード（トップ。src/components/Matchday.astro）：今の時刻の場面を時間割（src/lib/matchday.js）から選び、表示の前に出す
//   ?mode= は、ページに見本（demo）が入っているとき＝テスト用サイトだけで効く。tgPick(true) は、次の場面があるときだけ切りかえる（終わっても消さない）
export const MATCHDAY_EARLY = inline(String.raw`
  (function (card) {
    try {
      var plan = JSON.parse(card.querySelector('script').textContent),
        part = function (key) { return card.querySelector('[data-' + key + ']'); },
        demo = plan.demo && plan.demo[new URLSearchParams(location.search).get('mode')];
      if (demo) {
        demo.demo = 1;
        if (demo.k) demo.k += Date.now();
      }
      // 場面：f＝始まり、t＝終わり、m＝種類、a・w・s＝文、k＝キックオフ（秒読みに使う）
      card.tgPick = function (keep) {
        var now = Date.now(),
          scene = demo || plan.list.filter(function (x) { return x.f <= now && x.t > now; })[0] || null;
        if (!scene && keep) return;
        card.tgNow = scene;
        card.hidden = !scene;
        if (!scene) return;
        card.dataset.mode = scene.m;
        part('a').textContent = scene.a;
        part('w').textContent = scene.w;
        part('s').textContent = scene.s || '';
        part('c').hidden = !scene.k;
      };
      card.tgPick();
    } catch (e) {}
  })(document.currentScript.parentElement);
`);

// つながるページ移動（ランキングの背番号 → 選手ページの同じ背番号）：2つのページの <head> に置く。最初の表示より前に名前を付けるため
//   名前（global.css の .vt-pno）を付けるのは、押した背番号と行き先の背番号の1つずつだけ。画面の外にあるときは付けない。動き終わったら外す
//   押した背番号は sessionStorage の tg:pno に覚え、戻るボタンで戻ったときも同じ背番号へ戻す。メニューで移ったとき（tg:navjump）には何もしない
//   行き先の選手のカード（#no-〇〇）が読み込めるまで最初の表示を待つ（rel="expect"）。対応していないブラウザでは、ふつうに #no-〇〇 へ移る
export const PNO_EARLY = inline(String.raw`
  (function () {
    try {
      var KEY = 'tg:pno', CLS = 'vt-pno', pressed = null, store = sessionStorage,
        RANKING = /\/ranking\/$/, onRanking = RANKING.test(location.pathname),
        // 覚えた背番号：n＝番号、c＝押したランキングのカードの id
        getSaved = function () { try { return JSON.parse(store.getItem(KEY) || 'null'); } catch (e) { return null; } },
        // el だけに名前を付け、動き終わったら外す
        nameOnly = function (el, transition) {
          [].forEach.call(document.querySelectorAll('.' + CLS), function (x) { x.classList.remove(CLS); });
          if (!el) return;
          var box = el.getBoundingClientRect();
          if (!box.width || box.bottom < 0 || box.top > innerHeight) return;
          el.classList.add(CLS);
          var off = function () { el.classList.remove(CLS); };
          transition.finished.then(off, off);
        },
        // 選手ページの背番号の絵
        playerImg = function (saved) {
          var card = document.getElementById('no-' + saved.n);
          return card && card.querySelector('img.jersey');
        },
        // ランキングの行の背番号の絵
        rankingImg = function (saved) {
          var card = document.getElementById(saved.c);
          return card && card.querySelector('a.pno[href$="#no-' + saved.n + '"] img');
        };

      if (onRanking) document.addEventListener('click', function (e) {
        var link = e.target.closest && e.target.closest('a.pno');
        if (!link || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        pressed = link.firstElementChild;
        store.setItem(KEY, JSON.stringify({ n: link.hash.slice(4), c: link.closest('.rec').id }));
      });
      else {
        var first = getSaved();
        if (first && location.hash === '#no-' + first.n && 'onpagereveal' in window) {
          var wait = document.createElement('link');
          wait.rel = 'expect';
          wait.href = location.hash;
          wait.setAttribute('blocking', 'render');
          document.head.appendChild(wait);
        }
      }

      // ページを離れるとき
      addEventListener('pageswap', function (e) {
        var transition = e.viewTransition, saved = getSaved(), nav = e.activation;
        if (!transition || !saved) return;
        if (onRanking) nameOnly(pressed, transition);
        else if (location.hash === '#no-' + saved.n && nav && nav.navigationType === 'traverse' && nav.entry && RANKING.test(new URL(nav.entry.url).pathname)) nameOnly(playerImg(saved), transition);
      });

      // ページに来たとき
      addEventListener('pagereveal', function (e) {
        pressed = null;
        var transition = e.viewTransition, saved = getSaved(),
          nav = window.navigation && navigation.activation,
          from = nav && nav.from && nav.from.url && new URL(nav.from.url);
        if (!transition || !saved) return;
        if (onRanking) {
          if (from && from.hash === '#no-' + saved.n && nav.navigationType === 'traverse') nameOnly(rankingImg(saved), transition);
        } else if (location.hash === '#no-' + saved.n) {
          var img = playerImg(saved);
          if (!img) return;
          // たたまれたまとまりの中にあれば開く
          for (var p = img; p; p = p.parentElement) if (p.tagName === 'DETAILS') p.open = true;
          img.loading = 'eager';
          img.closest('.pcard').scrollIntoView({ block: 'start', behavior: 'instant' });
          nameOnly(img, transition);
        }
      });
    } catch (e) {}
  })();
`);

// メニューで移ったとき：ページの頭が一瞬見えてから飛ぶ「ぶれ」を出さない（ページ切りかえのアニメーションも、合わせたあとの位置で動く）
//   NAV_EARLY（<head>）：最初の表示を、ページの終わりの NAV_END まで待たせる（rel="expect"。対応していないブラウザは global.css の .nav-wait で隠す。0.6秒で必ず出す）
//   NAV_END（</body> の前）：表示の前に位置を合わせて見せる。合わせ方は src/scripts/site.js の「メニューで移ったときのスクロール位置」と同じ
export const NAV_EARLY = inline(String.raw`
  (function () {
    try {
      var nav = performance.getEntriesByType('navigation')[0];
      if (sessionStorage.getItem('tg:navjump') && sessionStorage.getItem('tg:navfrom') !== null && (!nav || nav.type === 'navigate')) {
        document.documentElement.classList.add('nav-wait');
        var wait = document.createElement('link');
        wait.rel = 'expect';
        wait.href = '#navend';
        wait.setAttribute('blocking', 'render');
        document.head.appendChild(wait);
      }
    } catch (e) {}
  })();
`);
export const NAV_END = inline(String.raw`
  (function () {
    try {
      var html = document.documentElement;
      if (!html.classList.contains('nav-wait')) return;
      var from = +sessionStorage.getItem('tg:navfrom'),
        menu = document.querySelector('.navtop'),
        menuY = menu ? Math.round(menu.getBoundingClientRect().top + scrollY) : 0,
        saved = sessionStorage.getItem('tg:scroll:' + location.pathname);
      scrollTo({ top: from < menuY ? from : (saved !== null ? Math.max(+saved, menuY) : menuY), behavior: 'instant' });
      html.classList.remove('nav-wait');
    } catch (e) {}
  })();
`);

// ページの切りかえの向き（見た目は src/styles/lively.css）：最初の表示の前に、メニューの並びで左へ移るときだけ「back」を付ける
//   同じページどうし・メニューにないページへは、「戻る」のときだけ back
export const SWEEP_EARLY = inline(String.raw`
  addEventListener('pagereveal', function (e) {
    try {
      var transition = e.viewTransition, nav = window.navigation && navigation.activation;
      if (!transition || !transition.types || !nav || !nav.from || !nav.from.url) return;
      var menu = [].map.call(document.querySelectorAll('.site-nav>ul>li>a'), function (a) { return a.pathname; }),
        from = menu.indexOf(new URL(nav.from.url).pathname),
        to = menu.indexOf(location.pathname);
      if (from >= 0 && to >= 0 && from !== to ? from > to : nav.navigationType === 'traverse' && nav.from.index > nav.entry.index) transition.types.add('back');
    } catch (err) {}
  });
`);

// 押したときに舞い上がるハート（押した場所に出すのは src/scripts/lively.js、見た目は lively.css の .heart-fx）
//   ページを移っても途中で消えないよう、舞っている途中のハートを sessionStorage の tg:hearts に覚え、次のページの最初の表示で、同じ場所・同じ瞬間から続ける
//   tgHearts([[押した x, y, はじける dx, dy, のぼる高さ, ゆれ, 傾き, 長さ(ms), すぎた時間(ms), 形（0 ハート・1 ボール・2 日向夏）], …]) → いま舞っている数
export const HEARTS_EARLY = inline(String.raw`
  (function () {
    var KEY = 'tg:hearts', SHAPES = ['${HEART_SVG}', '${BALL_SVG}', '${HYUGA_SVG}'], live = [], layer = null;

    window.tgHearts = function (list) {
      if (!list.length) return live.length;
      if (!layer) {
        layer = document.createElement('div');
        layer.className = 'heart-fx';
        layer.setAttribute('aria-hidden', 'true');
        layer.popover = 'manual';
      }
      if (!layer.isConnected) (document.body || document.documentElement).appendChild(layer);
      // 開き直すと、ほかの小さな窓より手前に出る
      if (!live.length && layer.showPopover) {
        if (layer.matches(':popover-open')) layer.hidePopover();
        layer.showPopover();
      }
      list.forEach(function (v) {
        var el = document.createElement('i'),
          at = function (x, y, deg, scale) {
            return { transform: 'translate(' + (v[0] + x) + 'px,' + (v[1] + y) + 'px) rotate(' + deg + 'deg) scale(' + scale + ')', opacity: 1 };
          },
          // 押した場所 → はじける → ゆれながらのぼる → 消える
          start = at(0, 0, 0, .3),
          burst = at(v[2], v[3], v[6], 1),
          rise = at(v[2] + v[5], v[3] - v[4] * .55, -v[6], 1),
          end = at(v[2] - v[5] * .4, v[3] - v[4], v[6] * .6, .8);
        start.easing = 'cubic-bezier(.1,.8,.3,1)';
        burst.offset = .22;
        burst.easing = 'ease-in';
        rise.offset = .65;
        rise.easing = 'ease-out';
        end.opacity = 0;
        el.innerHTML = SHAPES[v[9] || 0];
        if (v[9]) el.className = 'rare';
        layer.appendChild(el);
        var anim = el.animate([start, burst, rise, end], { duration: v[7], fill: 'both' }), item = { v: v, a: anim };
        anim.currentTime = v[8];
        live.push(item);
        anim.onfinish = anim.oncancel = function () {
          el.remove();
          live = live.filter(function (x) { return x !== item; });
          if (!live.length && layer.hidePopover && layer.matches(':popover-open')) layer.hidePopover();
        };
      });
      return live.length;
    };

    var save = function () {
        if (!live.length) return;
        try {
          sessionStorage.setItem(KEY, JSON.stringify({ t: Date.now(), l: live.map(function (item) { return item.v.slice(0, 8).concat(Math.round(item.a.currentTime || 0), item.v[9] || 0); }) }));
        } catch (e) {}
      },
      load = function () {
        try {
          var saved = JSON.parse(sessionStorage.getItem(KEY) || 'null');
          sessionStorage.removeItem(KEY);
          if (saved && Date.now() - saved.t < 1500) window.tgHearts(saved.l);
        } catch (e) {}
      };
    addEventListener('pageswap', save);
    addEventListener('pagehide', function () {
      if (!('onpageswap' in window)) save();
      live.slice().forEach(function (item) { item.a.cancel(); });
    });
    if ('onpagereveal' in window) addEventListener('pagereveal', load);
    else document.addEventListener('DOMContentLoaded', load);
  })();
`);
