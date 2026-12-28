// ほしい！の送信フォーム（src/components/WantForm.astro）。本文だけを送る（匿名）
// Turnstile（ボット対策）は、フォームが見えてきてから読み込む
const TS_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const whenTs = () =>
  new Promise(res => {
    if (window.turnstile) return res(window.turnstile);
    if (!document.getElementById('ts-js')) {
      const s = document.createElement('script');
      s.id = 'ts-js';
      s.src = TS_SRC;
      s.async = true;
      document.head.append(s);
    }
    const t = setInterval(() => {
      if (window.turnstile) {
        clearInterval(t);
        res(window.turnstile);
      }
    }, 150);
  });

for (const form of document.querySelectorAll('form[data-want-form]')) {
  const ta = form.querySelector('textarea[name="body"]');
  const len = form.querySelector('[data-len]');
  const msg = form.querySelector('.spot-msg'),
    send = form.querySelector('.spot-send');
  const say = (t, ok = false) => {
    msg.textContent = t;
    msg.classList.toggle('ok', ok);
  };
  const count = () => {
    len.textContent = String([...ta.value.trim()].length);
  };
  ta.addEventListener('input', count);

  const st = { id: undefined, token: '' };
  const render = async () => {
    if (st.id !== undefined) return;
    const ts = await whenTs();
    st.id = ts.render(form.querySelector('.ts'), {
      sitekey: form.dataset.sitekey,
      action: 'want',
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
    });
  };
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(
      es => {
        if (es.some(x => x.isIntersecting)) {
          io.disconnect();
          render();
        }
      },
      { rootMargin: '300px' },
    );
    io.observe(form);
  } else render();

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const f = new FormData(form);
    const body = String(f.get('body') || '').trim();
    if ([...body].length < 5) {
      say('もうひとこと、書いてみてください（5文字から）');
      return;
    }
    if ([...body].length > 400) {
      say('400字までで書いてください');
      return;
    }
    if (!st.token) {
      render();
      say('確認中です。少し待ってから、もう一度「送る」を押してください');
      return;
    }
    send.disabled = true;
    say('送っています…');
    try {
      const r = await fetch(form.dataset.api, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        body: JSON.stringify({ body, website: String(f.get('website') || ''), turnstile: st.token }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.ok) {
        ta.value = '';
        count();
        say('ありがとうございます！ちゃんと届きました。', true);
      } else say(d.error || '送れませんでした。時間をおいて、もう一度お試しください');
    } catch {
      say('送れませんでした。電波のよいところで、もう一度お試しください');
    } finally {
      send.disabled = false;
      st.token = '';
      try {
        window.turnstile?.reset(st.id);
      } catch {
        /* 次の送信で確認し直す */
      }
    }
  });
}
