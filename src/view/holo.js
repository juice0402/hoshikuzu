// 床の投影機の光の板（index.html の #holo）：3つの見せ方
//   生き物（12/9 しょーくん「コロニー左下あたりにSFで出そうなホログラム」）：名前と生態の箇条書き（中身は creature-info.js）
//   話す（12/9 夜・コロニーのAI＝assistant.js）：短いことば1〜3行（見出しは「おかえり」など・なくてもよい）・ms たつと消える
//   年表（12/9 夜）：投影機をタップすると、星の歩み（小さな絵＋いつ＋短い文）。スクロールできる・もう一度タップか ほかをタップで閉じる
//   生き物と年表（さわって出した物）を見せている間は、話すのは待つ（busy）
import { drawIcon } from './icons.js';

// はばに入るまで、字を少しずつ小さく（nowrap の行）
function fit(node, max, min) {
  let px = max;
  node.style.fontSize = `${px}px`;
  while (node.scrollWidth > node.clientWidth + 0.5 && px > min) { px -= 0.5; node.style.fontSize = `${px}px`; }
}
export function makeHolo(el) {
  const nameEl = el.querySelector('.hn'), list = el.querySelector('.hl');
  let shown = null, mode = null, timer = 0;
  const open = (m) => { mode = m; el.classList.toggle('talk', m === 'talk'); el.classList.toggle('log', m === 'log'); el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); };
  const close = () => { clearTimeout(timer); shown = null; mode = null; el.classList.remove('on'); };
  return {
    show(info, key) {
      if (shown === key && mode === 'info' && el.classList.contains('on')) return;
      clearTimeout(timer); shown = key;
      nameEl.textContent = info.name;
      list.replaceChildren(...info.lines.map((s) => { const li = document.createElement('li'); li.textContent = s.replace(/​/g, ''); return li; }));
      open('info'); // 新しい生き物のたびに、ちらついて立ち上がる
      fit(nameEl, 20, 12); for (const li of list.children) fit(li, 14, 10.5); // どの行も1行に（入らない行だけ字を小さく）
    },
    talk(title, lines, ms = 7000) {
      clearTimeout(timer); shown = 'talk';
      nameEl.textContent = title || '';
      list.replaceChildren(...lines.map((s) => { const li = document.createElement('li'); li.textContent = s; return li; }));
      open('talk');
      for (const li of list.children) fit(li, 15, 10.5);
      timer = setTimeout(() => { if (mode === 'talk') close(); }, ms);
    },
    // 12/10：留守のあいだを進めている間（くもり）：ことば＋進み具合の光の線（数字なし）。消えるのは talk・hide の時
    wait(lines, p) {
      if (shown !== 'wait' || !el.classList.contains('on')) {
        clearTimeout(timer); shown = 'wait';
        nameEl.textContent = '';
        const bar = document.createElement('li'); bar.className = 'bar'; bar.append(document.createElement('i'));
        list.replaceChildren(...lines.map((s) => { const li = document.createElement('li'); li.textContent = s; return li; }), bar);
        open('talk');
        for (const li of list.children) if (li !== bar) fit(li, 15, 10.5);
      }
      el.style.setProperty('--p', Math.max(0, Math.min(1, p)).toFixed(3));
    },
    timeline(items) {
      clearTimeout(timer); shown = 'log';
      nameEl.textContent = '星の あゆみ';
      list.replaceChildren(...items.map((it) => {
        const li = document.createElement('li'), cv = document.createElement('canvas'), w = document.createElement('i'), t = document.createElement('span');
        cv.width = cv.height = 16; drawIcon(cv, it.icon);
        if (it.sep) { li.className = 'sep'; li.append(cv); return li; } // 星の回の区切り：線と小さな星（数字なし）
        w.textContent = it.when; t.textContent = it.text;
        li.append(cv, w, t);
        if (it.act) { // きっかけの操作：ボタンと同じ絵を、その操作の色の光で（あの時 押した物とつなげる）
          const c2 = document.createElement('canvas'); c2.width = c2.height = 16; c2.className = 'cause'; drawIcon(c2, it.act);
          c2.style.setProperty('--cc', it.col); li.append(c2);
        }
        return li;
      }));
      open('log');
      for (const sp of list.querySelectorAll('li > span')) fit(sp, 14, 10); // 長い行は1行のまま字を小さく（生き物のホログラムと同じ）
      requestAnimationFrame(() => { list.scrollTop = list.scrollHeight; }); // さいきんの所から（上へスクロールすると むかし）
    },
    hide: close,
    get key() { return mode === 'info' ? shown : null; },
    get mode() { return el.classList.contains('on') ? mode : null; },
    get waiting() { return shown === 'wait' && el.classList.contains('on'); },
    get busy() { return el.classList.contains('on') && (mode === 'info' || mode === 'log'); },
  };
}
