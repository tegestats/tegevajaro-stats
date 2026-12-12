// テゲスタ！への連絡（src/pages/contact.astro）の「お問い合わせ」と「掲載をやめる依頼」
import { mountTs, wireSubmit } from './ts.js';
import { nameKeys, matchName } from '../lib/namesearch.js';

const ct = document.querySelector('form[data-contact-form]');
if (ct) wireSubmit(ct, mountTs(ct, 'contact'), f => {
  const body = { kind: String(f.get('kind') || ''), org: String(f.get('org') || ''), reply: String(f.get('reply') || ''), body: String(f.get('body') || ''), website: String(f.get('website') || '') };
  if (!body.kind) return 'ご連絡の種類を選んでください';
  if ([...body.body.trim()].length < 5) return 'ご連絡の内容を書いてください';
  return body;
}, '受け付けました。確認して対応します。ありがとうございます。');

const rm = document.querySelector('form[data-removal-form]');
if (rm) {
  // 種類のタブと名前検索（選手名と同じく、漢字・ひらがな・カタカナ・ローマ字で打つそばから絞り込む）
  const list = rm.querySelector('.rm-list');
  const rows = [...list.querySelectorAll(':scope > li')];
  // よみがないもの（リンク）は名前そのものを、よみ代わりに使う（カタカナの名前をひらがなでも探せるように）
  const keys = new Map(rows.map(li => [li, nameKeys({ name: li.dataset.name, kana: li.dataset.kana || li.dataset.name })]));
  const q = rm.querySelector('input[type="search"]');
  const tabs = rm.querySelector('.rm-tabs');
  const none = rm.querySelector('.rm-none');
  let kind = '';
  const draw = () => {
    const t = q.value.trim(); let shown = 0;
    for (const li of rows) {
      // 選んだものは、絞り込んでも見えたままにする（何を選んだか分かるように）
      const checked = !!li.querySelector('input:checked');
      const hit = !((!!kind && li.dataset.kind !== kind) || (!!t && !matchName(keys.get(li), t)));
      li.hidden = !hit && !checked;
      if (hit) shown++;
    }
    none.hidden = shown > 0;
  };
  q.addEventListener('input', draw);
  tabs.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    kind = b.dataset.kind || '';
    tabs.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    draw();
  });
  list.addEventListener('change', draw);
  // ?item=s5 で来たら、その掲載を選んでおく
  const want = new URLSearchParams(location.search).get('item') || '';
  const pre = /^[sl]\d{1,4}$/.test(want) ? list.querySelector(`input[value="${want}"]`) : null;
  if (pre) { pre.checked = true; draw(); }
  wireSubmit(rm, mountTs(rm, 'removal'), f => {
    const body = { item: String(f.get('item') || ''), reason: String(f.get('reason') || ''), note: String(f.get('note') || ''), website: String(f.get('website') || '') };
    if (!body.item) return '掲載をやめてほしいものを選んでください';
    if (!body.reason) return '理由を選んでください';
    return body;
  }, '受け付けました。確認できしだい、取り下げます。', () => { rm.reset(); draw(); });
}
