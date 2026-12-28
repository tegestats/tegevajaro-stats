// 投稿フォームの折りたたみ（details.post-fold）。ふだんはボタン1つにして縦をおさえる
// そのフォームの場所（#post・#write）へのリンクで来たとき・押したときは、開いておく。?odai= で来たときも開く
const folds = [...document.querySelectorAll('details.post-fold')];
const openFor = () => {
  const id = location.hash.slice(1);
  for (const d of folds) {
    const box = d.closest('[id]');
    if (
      (id && box && box.id === id) ||
      (d.dataset.odai !== undefined && new URLSearchParams(location.search).has('odai'))
    )
      d.open = true;
  }
};
openFor();
addEventListener('hashchange', openFor);
// 同じページの中の #post・#write へのリンク（hash が変わらないときも開く）
document.addEventListener('click', e => {
  const a = e.target.closest?.('a[href^="#"]');
  if (!a) return;
  const box = document.getElementById(a.getAttribute('href').slice(1));
  const d = box?.querySelector('details.post-fold');
  if (d) d.open = true;
});
