// 電波がなくてもカードを開けるように、画面の部品をスマホに置く係（sw.js）を頼む。できないスマホでは、いつもどおり
export function keepPage(url) {
  if (!url || !('serviceWorker' in navigator)) return;
  const go = () =>
    navigator.serviceWorker.register(url, { updateViaCache: 'none' }).catch(() => {
      /* 使えないときは、電波があるときだけ開ける */
    });
  if (document.readyState === 'complete') go();
  else addEventListener('load', go, { once: true });
}
