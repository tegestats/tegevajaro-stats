// 声の打ち上げの動き。形は src/components/Koe.astro。メガホンを鳴らすたびに次の3つがラッパの口から飛び出し、前の3つは上へ抜けていく
import { stillMode } from './play.js';
const GUARD = 1000; // 上がりきるまでの間に押しなおしても、重ねて出さない（連打よけ）

export async function setup(el) {
  const box = el.querySelector('[data-box]');
  let cur = box.querySelector('.koe-set');
  const proto = cur.querySelector('.koe-b'),
    base = proto.getAttribute('href').replace(/#.*$/, '');
  const res = await fetch(el.dataset.src);
  if (!res.ok) throw new Error('koe');
  const list = await res.json();
  let queue = [],
    last = 0;
  const horn = el.querySelector('.koe-horn');
  const wag = c => {
    horn.classList.remove('hey', 'hey2', 'toot');
    void horn.offsetWidth;
    horn.classList.add(c);
  };
  // 動き終わったら印を外す（残すと、カーソルを外したときに首ふりがやり直しになる）。鳴らしたときは、最後の音の波まで待つ
  horn.addEventListener('animationend', e => {
    if (/^kh-hey/.test(e.animationName) || (e.animationName === 'kh-wave' && !e.target.nextElementSibling))
      horn.classList.remove('hey', 'hey2', 'toot');
  });
  // マウスをのせたら小さく首をふる。ほかの動きの途中には割りこまない
  horn.addEventListener('pointerenter', e => {
    if (e.pointerType === 'mouse' && !stillMode() && !/hey|toot/.test(horn.className)) wag('hey2');
  });
  horn.addEventListener('blur', () => horn.classList.remove('tapped'));
  // 画面に入ったら1回だけ「押せるよ」と首をふる（動きを減らす設定では CSS 側で動かない）
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(
      es => {
        if (es.some(e => e.isIntersecting)) {
          io.disconnect();
          if (!last) wag('hey');
        }
      },
      { threshold: 1 },
    );
    io.observe(horn);
  }
  // 吹き出しの出どころを、メガホンの口の位置に合わせる
  const aim = set => {
    const m = horn.querySelector('.kh-mouth').getBoundingClientRect();
    const from = [...set.children].map(b => {
      const r = b.getBoundingClientRect();
      return [m.x + m.width / 2 - r.x - r.width / 2, m.y + m.height / 2 - r.y - r.height / 2];
    });
    from.forEach(([x, y], i) => {
      set.children[i].style.setProperty('--fx', `${x}px`);
      set.children[i].style.setProperty('--fy', `${y}px`);
    });
  };
  // 開くたびに順番を変える。ひとまわりするまで同じ声は出さない
  const next = () => {
    if (!queue.length) {
      queue = [...list];
      for (let i = queue.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [queue[i], queue[j]] = [queue[j], queue[i]];
      }
    }
    return queue.pop();
  };
  const bubble = k => {
    const a = proto.cloneNode(true);
    a.href = `${base}#r${k.n}`;
    a.querySelector('.koe-t').replaceChildren(
      ...k.t.split('\u200B').flatMap((s, i) => (i ? [document.createElement('wbr'), s] : [s])),
    );
    a.querySelector('.koe-nm').textContent = k.by;
    a.querySelector('.koe-m').hidden = !k.m;
    return a;
  };
  return {
    press(e) {
      // マウスや指で押したあとは、別のキーを押しても選択の枠を出さない（キーボードで押したときは detail が 0。枠を出す）
      horn.classList.toggle('tapped', e?.detail > 0 && document.activeElement === horn);
      const now = performance.now();
      if (last && now - last < GUARD) return;
      last = now;
      const still = stillMode(),
        old = cur,
        opened = el.classList.contains('open');
      const want = Math.min(3, list.length),
        picks = [];
      while (picks.length < want) {
        const k = next();
        if (!picks.includes(k)) picks.push(k);
      }
      cur = document.createElement('div');
      cur.className = 'koe-set';
      cur.append(...picks.map(bubble));
      // 文の長さで高さが縮んだり伸びたりして、下がずれないように（広がるだけ）
      if (opened) box.style.minHeight = `${box.offsetHeight}px`;
      el.classList.add('open');
      if (still || !opened) {
        box.replaceChildren(cur);
      } else {
        for (const x of box.querySelectorAll('.koe-set.out')) x.remove();
        old.classList.remove('up');
        old.classList.add('out');
        old.inert = true;
        box.append(cur);
        old.lastElementChild.addEventListener('animationend', () => old.remove(), { once: true });
      }
      if (!still) {
        wag('toot');
        aim(cur);
        cur.classList.add('up');
        // 並び終わったら印を外す（残すと、マウスを乗せて外したときに「ぷるん」と入れかわって、もう一度飛び出してしまう）
        const set = cur;
        set.lastElementChild.addEventListener('animationend', () => set.classList.remove('up'), { once: true });
      }
    },
  };
}
