// みやざき（src/components/SpotForm.astro）・リンク（src/components/LinkForm.astro）の投稿フォーム
import { mountTs, wireSubmit } from './ts.js';

for (const form of document.querySelectorAll('form[data-post-form="spot"]')) {
  wireSubmit(
    form,
    mountTs(form, 'spot'),
    f => {
      const b = Object.fromEntries(['name', 'info', 'x_handle', 'website'].map(k => [k, String(f.get(k) || '')]));
      if (!b.name.trim() || !b.info.trim()) return '「場所の名前」と「ひとこと」を入れてください';
      b.x_handle = b.x_handle.trim().replace(/^[@＠]/, '');
      if (b.x_handle && !/^[A-Za-z0-9_]{1,15}$/.test(b.x_handle))
        return 'X のユーザー名は「@」のあとの英数字（と _）を15文字まで入れてください';
      return b;
    },
    'ありがとうございます！確認してから載せます。',
  );
}

for (const form of document.querySelectorAll('form[data-post-form="link"]')) {
  wireSubmit(
    form,
    mountTs(form, 'link'),
    f => {
      const url = String(f.get('url') || '').trim();
      if (!url) return 'URL を入れてください';
      if (!/^(https?:\/\/)?[^\s/]+\.[^\s/]{2,}/i.test(url))
        return 'URL の形になっていないようです（https:// から始まるアドレスを入れてください）';
      return { url, website: String(f.get('website') || '') };
    },
    'ありがとうございます！確認してから載せます。',
  );
}
