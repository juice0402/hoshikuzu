// 生き物のホログラム（12/9 しょーくん「コロニー左下あたりにSFで出そうなホログラム」）
//   index.html の #holo（左下の床の投影機から立ち上がる光の板）に、名前と生態の箇条書きを入れて見せる・消す
//   中身は creature-info.js。見せている間に その系統がいなくなったら、そのまま消える（main.js）
// はばに入るまで、字を少しずつ小さく（nowrap の行）
function fit(node, max, min) {
  let px = max;
  node.style.fontSize = `${px}px`;
  while (node.scrollWidth > node.clientWidth + 0.5 && px > min) { px -= 0.5; node.style.fontSize = `${px}px`; }
}
export function makeHolo(el) {
  const nameEl = el.querySelector('.hn'), list = el.querySelector('.hl');
  let shown = null;
  return {
    show(info, key) {
      if (shown === key && el.classList.contains('on')) return;
      shown = key;
      nameEl.textContent = info.name;
      list.replaceChildren(...info.lines.map((s) => { const li = document.createElement('li'); li.textContent = s.replace(/\u200b/g, ''); return li; }));
      fit(nameEl, 20, 12); for (const li of list.children) fit(li, 14, 10.5); // どの行も1行に（入らない行だけ字を小さく）
      el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); // 新しい生き物のたびに、ちらついて立ち上がる
    },
    hide() { shown = null; el.classList.remove('on'); },
    get key() { return shown; },
  };
}
