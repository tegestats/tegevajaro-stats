// ほしい！の送信フォーム（src/components/WantForm.astro）
// - 種類のボタン：選ぶと入力欄の例（placeholder）が変わる。本文へは移らない（スマホでキーボードが急に出ないように）
// - ?kind=ランキング で来たら、その種類を選んだ状態にする
// - Turnstile（ボット対策）は、フォームが見えてきてから読み込む
const TS_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const whenTs = () => new Promise(res => {
  if (window.turnstile) return res(window.turnstile);
  if (!document.getElementById('ts-js')) {
    const s = document.createElement('script');
    s.id = 'ts-js'; s.src = TS_SRC; s.async = true;
    document.head.append(s);
  }
  const t = setInterval(() => { if (window.turnstile) { clearInterval(t); res(window.turnstile); } }, 150);
});

for (const form of document.querySelectorAll('form[data-want-form]')) {
  const ta = form.querySelector('textarea[name="body"]');
  const len = form.querySelector('[data-len]');
  const msg = form.querySelector('.spot-msg'), send = form.querySelector('.spot-send');
  const say = (t, ok = false) => { msg.textContent = t; msg.classList.toggle('ok', ok); };
  const count = () => { len.textContent = String([...ta.value.trim()].length); };
  ta.addEventListener('input', count);

  let examples = {};
  try { examples = JSON.parse(form.dataset.examples || '{}'); } catch { /* 例なしでも送れる */ }
  const kinds = [...form.querySelectorAll('[data-kind]')];
  let kind = kinds[0]?.dataset.kind || 'その他';
  const pick = k => {
    const b = kinds.find(x => x.dataset.kind === k); if (!b) return;
    kind = k;
    for (const x of kinds) { const on = x === b; x.setAttribute('aria-checked', String(on)); x.setAttribute('aria-pressed', String(on)); }
    if (examples[k]) ta.placeholder = examples[k];
  };
  for (const b of kinds) b.addEventListener('click', () => pick(b.dataset.kind));
  const want = new URLSearchParams(location.search).get('kind');
  if (want) pick(want);

  // Turnstile：見えてきたら用意する
  const st = { id: undefined, token: '' };
  const render = async () => {
    if (st.id !== undefined) return;
    const ts = await whenTs();
    st.id = ts.render(form.querySelector('.ts'), {
      sitekey: form.dataset.sitekey, action: 'want', language: 'ja', appearance: 'interaction-only',
      callback: t => { st.token = t; }, 'expired-callback': () => { st.token = ''; }, 'error-callback': () => { st.token = ''; },
    });
  };
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => { if (es.some(x => x.isIntersecting)) { io.disconnect(); render(); } }, { rootMargin: '300px' });
    io.observe(form);
  } else render();

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const f = new FormData(form);
    const body = String(f.get('body') || '').trim(), nickname = String(f.get('nickname') || '').trim();
    if ([...body].length < 5) { say('もうひとこと、書いてみてください（5文字から）'); return; }
    if ([...body].length > 400) { say('400字までで書いてください'); return; }
    if (!st.token) { render(); say('確認中です。少し待ってから、もう一度「送る」を押してください'); return; }
    send.disabled = true; say('送っています…');
    try {
      const r = await fetch(form.dataset.api, { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'omit', referrerPolicy: 'no-referrer',
        body: JSON.stringify({ kind, nickname, body, website: String(f.get('website') || ''), turnstile: st.token }) });
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.ok) { ta.value = ''; count(); say('ありがとうございます！確認して、ほしい！ボードに載せます。ほかにも思いついたら、何件でもどうぞ。', true); }
      else say(d.error || '送れませんでした。時間をおいて、もう一度お試しください');
    } catch { say('送れませんでした。電波のよいところで、もう一度お試しください'); }
    finally {
      send.disabled = false; st.token = '';
      try { window.turnstile?.reset(st.id); } catch { /* 次の送信で確認し直す */ }
    }
  });
}
