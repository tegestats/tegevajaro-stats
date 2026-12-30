// Turnstile（ボット対策）の共通部品。1ページに複数のフォームがあっても、スクリプトは1回だけ読み込む
// mountTs(form, action, more)：more は Turnstile に足す設定（人の操作が要るときの知らせなど）。フォームが見えてきたら（または触ったら）その中の .ts に作る。st.token に確認の結果が入る
const TS_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
export const whenTs = () =>
  new Promise(res => {
    if (window.turnstile) return res(window.turnstile);
    if (!document.getElementById('ts-js')) {
      const s = document.createElement('script');
      s.id = 'ts-js';
      s.src = TS_SRC;
      s.async = true;
      s.onerror = () => s.remove(); // 電波がなくて読めなかったときは外す（次に頼まれたとき、読み直せるように）
      document.head.append(s);
    }
    const t = setInterval(() => {
      if (window.turnstile) {
        clearInterval(t);
        res(window.turnstile);
      }
    }, 150);
  });

export function mountTs(form, action, more = {}) {
  const st = { id: undefined, token: '', busy: false };
  st.render = async () => {
    if (st.id !== undefined || st.busy) return;
    st.busy = true;
    const ts = await whenTs();
    st.id = ts.render(form.querySelector('.ts'), {
      sitekey: form.dataset.sitekey,
      action,
      language: document.documentElement.lang === 'en' ? 'en' : 'ja',
      appearance: 'interaction-only',
      callback: t => {
        st.token = t;
      },
      'expired-callback': () => {
        st.token = '';
      },
      'error-callback': () => {
        st.token = '';
      },
      ...more,
    });
  };
  st.reset = () => {
    st.token = '';
    try {
      window.turnstile?.reset(st.id);
    } catch {
      /* 次の送信で確認し直す */
    }
  };
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(
      es => {
        if (es.some(x => x.isIntersecting)) {
          io.disconnect();
          st.render();
        }
      },
      { rootMargin: '300px' },
    );
    io.observe(form);
  } else st.render();
  form.addEventListener('focusin', () => st.render());
  return st;
}

// 送る：check が文字列を返したらそれを表示、オブジェクトならそれを送る。done は送れたあとの片付け
export function wireSubmit(form, st, check, okText, done = () => form.reset()) {
  const msg = form.querySelector('.spot-msg'),
    send = form.querySelector('.spot-send');
  const say = (t, ok = false) => {
    msg.textContent = t;
    msg.classList.toggle('ok', ok);
  };
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const body = check(new FormData(form));
    if (typeof body === 'string') {
      say(body);
      return;
    }
    if (!st.token) {
      st.render();
      say('確認中です。少し待ってから、もう一度「送る」を押してください');
      return;
    }
    send.disabled = true;
    say('送っています…');
    try {
      const r = await fetch(form.dataset.api, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...body, turnstile: st.token }),
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.ok) {
        done();
        say(okText, true);
      } else say(d.error || '送れませんでした。時間をおいて、もう一度お試しください');
    } catch {
      say('送れませんでした。電波のよいところで、もう一度お試しください');
    } finally {
      send.disabled = false;
      st.reset();
    }
  });
  return say;
}
