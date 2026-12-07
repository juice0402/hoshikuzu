// 画面のボタンと知らせ（数字は出さない）
// ・ボタンは枠なしの「1行：小さなドット絵＋短いことば＋下線」。要るときだけ右から左へすっと入り、要らなくなると右へ帰る
// ・入ってきた時と押せるようになった時に、光が下線を左へ走りぬける（文字と下線が残る）
// ・星屑が足りない間は、下線に光が右からたまっていく
// ・できごとは、絵だけの知らせが右から流れてきて左へ抜ける
import { drawIcon } from './icons.js';

// defs：{ key: { label, icon, kind } }。kind は 'gold'（材料）・'corner'（右上）
export function makeDock(root, defs, onPress) {
  const els = {};
  for (const [k, d] of Object.entries(defs)) {
    const b = document.createElement('button');
    b.className = `pb ${d.kind || ''}`;
    b.innerHTML = '<span class="txt"><canvas width="16" height="16"></canvas><b></b></span><i class="rule"><i class="spark"></i></i><i class="charge"></i>';
    b.querySelector('b').textContent = d.label;
    b.setAttribute('aria-label', d.label);
    b.tabIndex = -1;
    b.addEventListener('click', () => {
      if (!b.classList.contains('in') || !b.classList.contains('ready')) return;
      // 出てきたばかり・場所が変わったばかりのボタンは、少しのあいだ押せない（連打していた指で、入れかわったボタンを押してしまわないように）
      if (performance.now() - els[k].since < (d.kind === 'gold' ? 1000 : 650)) return;
      b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
      onPress(k);
    });
    root.appendChild(b);
    els[k] = { b, icon: d.icon, dim: null, ready: null, shown: false, slot: -1, charge: -1, since: 0 };
  }
  // want：[[key, slot, charge 0〜1], ...]。入っていないボタンは右へ帰る
  // 光の筋を1回走らせる（d＝待つ時間）
  const sweep = (b, d) => { b.style.setProperty('--d', `${d}ms`); b.classList.remove('sweep'); void b.offsetWidth; b.classList.add('sweep'); };
  function update(want) {
    const on = new Map(want.map(([k, slot, c]) => [k, [slot, c]]));
    for (const [k, e] of Object.entries(els)) {
      const w = on.get(k);
      if (!w) {
        if (e.shown) { e.shown = false; e.b.style.setProperty('--d', '0ms'); e.b.classList.remove('in', 'sweep'); }
        continue;
      }
      const [slot, c] = w, ready = c >= 1;
      if (slot !== e.slot) { e.slot = slot; e.since = performance.now(); e.b.style.setProperty('--slot', slot); }
      const q = Math.round(Math.min(1, c) * 20) / 20;
      if (q !== e.charge) { e.charge = q; e.b.style.setProperty('--c', q); }
      if (ready !== e.ready) {
        if (ready && e.shown && e.ready === false) sweep(e.b, 0); // たまりきった：光が走って押せるように
        e.ready = ready; e.b.classList.toggle('ready', ready);
        drawIcon(e.b.querySelector('canvas'), e.icon, !ready);
      }
      if (!e.shown) { // 下の行から順に、右から左へ
        e.shown = true; e.since = performance.now();
        const d = 60 + slot * 90;
        requestAnimationFrame(() => { e.b.classList.add('in'); sweep(e.b, d); });
      }
    }
  }
  // 列のはばを、いちばん長いことばに合わせる（どの行も左のはしがそろう）。フォントを読んだあとと画面の大きさが変わった時に
  function fit() {
    let w = 0;
    for (const e of Object.values(els)) w = Math.max(w, e.b.querySelector('.txt').offsetWidth);
    if (w) root.style.setProperty('--colw', `${Math.ceil(w + 12)}px`);
  }
  document.fonts?.load('17px "Stick Hoshi"', '集める').then(fit, fit);
  return { update, fit };
}

// 知らせは1つずつ順番に（たまっても新しい2つだけ）
export function makeToast(el, ms = 3400) {
  const cv = el.querySelector('canvas'), queue = [];
  let busy = false;
  function next() {
    if (!queue.length) { busy = false; return; }
    busy = true;
    drawIcon(cv, queue.shift());
    el.classList.remove('go'); void el.offsetWidth; el.classList.add('go');
    setTimeout(next, ms);
  }
  return (icon) => {
    queue.push(icon);
    while (queue.length > 2) queue.shift();
    if (!busy) next();
  };
}

// できごと → 知らせの絵（ない種類は出さない）
export function eventIcon(ev) {
  switch (ev.type) {
    case 'planet': return 'planet';
    case 'life': case 'revival': return 'sprout';
    case 'extinct': return 'gone';
    case 'climate': return ev.tags?.dir > 0 ? 'warm' : 'cool';
    case 'civ': return 'house';
    case 'tech': return 'spark';
    case 'float': return 'float';
    case 'ruin': return 'ruin';
    case 'oxygen': return 'bubble';
    case 'comet': case 'impact': case 'tilt': case 'volcano': return ev.type;
    default: return null;
  }
}
