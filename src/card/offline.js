// 電波がなくてもカードを開けるように、画面の部品をスマホに置く係（sw.js）を頼む。できないスマホでは、いつもどおり
export function keepPage(url) {
  if (!url || !('serviceWorker' in navigator)) return;
  // 英語で見ている人：係が動き出したら、英語の辞書も置いてもらう
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (document.documentElement.lang === 'en') fetch('/i18n/en.json').catch(() => {});
  });
  const go = () =>
    navigator.serviceWorker.register(url, { updateViaCache: 'none' }).catch(() => {
      /* 使えないときは、電波があるときだけ開ける */
    });
  if (document.readyState === 'complete') go();
  else addEventListener('load', go, { once: true });
}
