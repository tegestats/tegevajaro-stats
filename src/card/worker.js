// 電波がないときに、カードの画面（/card/・遊び方・安心ガイド）を開けるようにする係。
// - 電波があるときは、いつも新しい画面を出す。つながらない・4秒待っても来ないときだけ、置いてある画面を出す
// - 置くのは、このサイトの画面と部品だけ。カードの中身・QR・受付（worker-card）とのやりとりは置かない
// - 画面と部品は、いつも同じ版のそろいで入れかえる（部品が全部そろってから、画面を置く）
const STORE = 'tg-card-1';
const HOME = new URL('./', self.location).pathname;
const PAGES = [HOME, `${HOME}guide/`, `${HOME}safety/`];
const WORDS = '/i18n/en.json'; // 英語の辞書。英語で見ている人のスマホにだけ置く
const WAIT = 4000;
const PART = /\/_astro\/[\w.-]+\.(?:js|css|webp|svg|png)(?:\?v=\w+)?/g;
const LOGO = /\/(?:logo-tegesta|favicon)\.svg/g;
const NEAR = /["'`(]\.\/([\w.-]+\.(?:js|css|webp|svg|png)(?:\?v=\w+)?)/g;
const good = r => r.ok && r.type === 'basic' && !r.redirected; // パスワードの画面・エラーの画面は置かない
// 名前に版の印（?v= か、中身から作った記号）があるものは、同じ名前なら中身も同じ
const fixed = u => /\?v=\w+$|\.[\w-]{8}\.(?:webp|svg|png)$/.test(u);
const partsOf = text => [
  ...(text.match(PART) || []),
  ...(text.match(LOGO) || []),
  ...[...text.matchAll(NEAR)].map(m => `/_astro/${m[1]}`),
];

/** 画面1つと、その画面が使う部品を全部置く。1つでも取れなければ、前のそろいを残す */
async function keep(path, res) {
  const store = await caches.open(STORE);
  const html = await res.clone().text();
  const old = await store.match(path);
  if (old && (await old.text()) === html) return;
  const seen = new Set();
  const fresh = [];
  let next = partsOf(html);
  while (next.length) {
    const urls = [...new Set(next)].filter(u => !seen.has(u));
    urls.forEach(u => seen.add(u));
    const found = await Promise.all(
      urls.map(async u => {
        let r = fixed(u) && (await store.match(u));
        if (!r) {
          r = await fetch(u, fixed(u) ? {} : { cache: 'no-cache' });
          if (!good(r)) throw new Error(u);
          fresh.push([u, r.clone()]);
        }
        return /\.(?:js|css)(?:\?|$)/.test(u) ? partsOf(await r.text()) : [];
      }),
    );
    next = found.flat();
  }
  for (const [u, r] of fresh) await store.put(u, r);
  await store.put(path, res);
}
/** どの画面も使わなくなった部品を消す */
async function tidy() {
  const store = await caches.open(STORE);
  const used = new Set([...PAGES, WORDS]);
  const walk = async text => {
    for (const u of partsOf(text)) {
      if (used.has(u)) continue;
      used.add(u);
      const r = /\.(?:js|css)(?:\?|$)/.test(u) && (await store.match(u));
      if (r) await walk(await r.text());
    }
  };
  for (const p of PAGES) {
    const r = await store.match(p);
    if (r) await walk(await r.text());
  }
  for (const q of await store.keys()) {
    const u = new URL(q.url);
    if (!used.has(u.pathname + u.search)) await store.delete(q);
  }
}
let line = Promise.resolve(); // 入れかえは1つずつ
const later = fn => (line = line.then(fn).catch(() => {}));
const save = (path, res) => later(() => keep(path, res).then(tidy));

async function page(event, path) {
  const net = fetch(event.request);
  event.waitUntil(
    net.then(
      r => {
        if (r.status === 404 || r.status === 410) return later(() => caches.delete(STORE)); // やめたページは残さない
        return good(r) ? save(path, r.clone()) : null;
      },
      () => {},
    ),
  );
  const kept = async () => (await caches.open(STORE)).match(path);
  let timer;
  const slow = new Promise(ok => {
    timer = setTimeout(() => ok(null), WAIT);
  });
  try {
    const r = (await Promise.race([net, slow])) || (await kept()) || (await net);
    if (r.status !== 401) return r;
    // テスト用サイトのパスワード：係を通すと入力欄が出ないことがあるので、係を外して開き直す（開けたら、また頼まれる）
    await self.registration.unregister();
    return Response.redirect(self.location.origin + path);
  } catch (e) {
    const r = await kept();
    if (r) return r;
    throw e;
  } finally {
    clearTimeout(timer);
  }
}
self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(
    Promise.all(
      PAGES.map(async p => {
        const r = await fetch(p, { cache: 'no-cache' });
        if (good(r)) await save(p, r);
      }),
    ).catch(() => {}),
  );
});
self.addEventListener('activate', event => {
  event.waitUntil(
    Promise.all([
      self.clients.claim(),
      caches
        .keys()
        .then(ks => Promise.all(ks.filter(k => k.startsWith('tg-card-') && k !== STORE).map(k => caches.delete(k)))),
    ]),
  );
});
self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  // 置くときの名前は道の部分だけ（QRの中身などの # より後ろは使わない・残さない）
  if (request.mode === 'navigate') {
    if (PAGES.includes(url.pathname)) event.respondWith(page(event, url.pathname));
    return;
  }
  // 部品：版の印があるものは、置いてあるものを使う。印がないものは、新しいものが先
  const path = url.pathname + url.search;
  const kept = async () => (await caches.open(STORE)).match(path);
  if (fixed(path) && url.pathname.startsWith('/_astro/')) event.respondWith(kept().then(r => r || fetch(request)));
  else if (path === WORDS)
    event.respondWith(
      fetch(request).then(
        r => {
          if (good(r)) {
            const copy = r.clone();
            event.waitUntil(caches.open(STORE).then(s => s.put(WORDS, copy)));
          }
          return r;
        },
        async e => {
          const r = await kept();
          if (r) return r;
          throw e;
        },
      ),
    );
  else if (partsOf(path).includes(path))
    event.respondWith(
      fetch(request).catch(async e => {
        const r = await kept();
        if (r) return r;
        throw e;
      }),
    );
});
