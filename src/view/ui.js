// 画面のボタンと知らせ（数字は出さない）
// ・ボタンは「小さなドット絵＋短いことば」。要るときだけ右からすっと入り、要らなくなると右へ帰る
// ・星屑が足りない間は、ボタンの中に光が下からたまっていく。たまりきると光って押せる
// ・できごとは、絵だけの小さな札が右から流れてきて左へ抜ける
import { drawIcon } from './icons.js';

// defs：{ key: { label, icon, kind } }。kind は 'gold'（材料）・'corner'（右上）
export function makeDock(root, defs, onPress) {
  const els = {};
  for (const [k, d] of Object.entries(defs)) {
    const b = document.createElement('button');
    b.className = `pb ${d.kind || ''}`;
    b.innerHTML = '<span class="face notch"><i class="fill"></i><canvas width="16" height="16"></canvas><b></b></span>';
    b.querySelector('b').textContent = d.label;
    b.setAttribute('aria-label', d.label);
    b.tabIndex = -1;
    b.addEventListener('click', () => {
      if (!b.classList.contains('in') || !b.classList.contains('ready')) return;
      b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
      onPress(k);
    });
    root.appendChild(b);
    els[k] = { b, icon: d.icon, dim: null, ready: null, shown: false, slot: -1, charge: -1 };
  }
  // want：[[key, slot, charge 0〜1], ...]。入っていないボタンは右へ帰る
  function update(want) {
    const on = new Map(want.map(([k, slot, c]) => [k, [slot, c]]));
    let order = 0;
    for (const [k, e] of Object.entries(els)) {
      const w = on.get(k);
      if (!w) {
        if (e.shown) { e.shown = false; e.b.style.transitionDelay = '0ms'; e.b.classList.remove('in'); }
        continue;
      }
      const [slot, c] = w, ready = c >= 1;
      if (slot !== e.slot) { e.slot = slot; e.b.style.setProperty('--slot', slot); }
      if (!e.shown) { e.shown = true; e.b.style.transitionDelay = `${60 + order++ * 70}ms`; requestAnimationFrame(() => e.b.classList.add('in')); }
      const q = Math.round(Math.min(1, c) * 20) / 20;
      if (q !== e.charge) { e.charge = q; e.b.style.setProperty('--c', q); }
      if (ready !== e.ready) { // 光る演出は CSS（.in.ready になった時に1回）
        e.ready = ready; e.b.classList.toggle('ready', ready);
        drawIcon(e.b.querySelector('canvas'), e.icon, !ready);
      }
    }
  }
  return { update };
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
    default: return null;
  }
}
