// 生き物のホログラム（12/9 しょーくん「コロニー左下あたりにSFで出そうなホログラム」）
//   index.html の #holo（左下の床の投影機から立ち上がる光の板）に、名前と生態の箇条書きを入れて見せる・消す
//   中身は creature-info.js。見せている間に その系統がいなくなったら、そのまま消える（main.js）
export function makeHolo(el) {
  const nameEl = el.querySelector('.hn'), list = el.querySelector('.hl');
  let shown = null;
  return {
    show(info, key) {
      if (shown === key && el.classList.contains('on')) return;
      shown = key;
      nameEl.textContent = info.name;
      const room = nameEl.clientWidth || 170, n = [...info.name].length; // 長い名前は字を小さく（1行に入れる）
      nameEl.style.fontSize = `${Math.max(11, Math.min(17, Math.floor(room / (n * 1.08))))}px`;
      nameEl.style.letterSpacing = n > 9 ? '.03em' : '';
      list.replaceChildren(...info.lines.map((s) => { const li = document.createElement('li'); li.textContent = s; return li; }));
      el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); // 新しい生き物のたびに、ちらついて立ち上がる
    },
    hide() { shown = null; el.classList.remove('on'); },
    get key() { return shown; },
  };
}
