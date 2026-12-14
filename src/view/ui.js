// 画面のボタンと知らせ（数字は出さない）
// ・ボタンは枠なしの「1行：小さなドット絵＋短いことば＋下線」。要るときだけ右から左へすっと入り、要らなくなると左へ抜けていく
// ・場面が変わる時は、前のボタンが左へ抜けきってから、新しいボタンが下の行から順に右から入る。出そろうまで押せない（連打の指で押さない）
// ・入ってきた時と押せるようになった時に、光が下線を左へ走りぬける（文字と下線が残る）
// ・星屑が足りない間は、下線に光が右からたまっていく
// ・できごとは、絵だけの知らせが右から流れてきて左へ抜ける
import { drawIcon } from './icons.js';

// 12/15 U2：星ができる前の集める回数 → 段 0〜3（1/4・2/4・3/4 で上がる。星があれば 0）
export const gatherStepOf = (planet, got, at) => (planet ? 0 : Math.max(0, Math.min(3, Math.floor((4 * got) / Math.max(1, at)))));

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
      // 出そろうまで・場所が変わったばかりの間は押せない（連打していた指で、入れかわったボタンを押してしまわないように）
      const now = performance.now();
      if (now < els[k].readyAt || now - els[k].moved < 500) return;
      b.classList.remove('pop', 'step', 'point'); void b.offsetWidth; b.classList.add('pop'); // step：12/15 U2 の段の光（次に押した時は ふつうの手ごたえに）
      onPress(k);
    });
    root.appendChild(b);
    els[k] = { b, icon: d.icon, dim: null, ready: null, shown: false, slot: -1, charge: -1, readyAt: 0, moved: -1e9, delay: 60, outT: 0, corner: d.kind === 'corner' };
  }
  const EXIT_MS = 200; // 左へ抜けはじめてから、新しいボタンが入りはじめるまで（少し重なって、すれちがうように）
  const OUT_MS = 800; // 抜けきるまで（そのあと見えないまま右へもどす）
  // want：[[key, slot, charge 0〜1], ...]。入っていないボタンは左へ抜ける（上の壁のボタンは、もと来た方へ帰る）
  // 光の筋を1回走らせる（d＝待つ時間）
  const sweep = (b, d) => { b.style.setProperty('--d', `${d}ms`); b.classList.remove('sweep'); void b.offsetWidth; b.classList.add('sweep'); };
  function update(want) {
    const now = performance.now(), on = new Map(want.map(([k, slot, c]) => [k, [slot, c]]));
    let leaving = 0;
    const gone = Object.keys(els).filter((k) => els[k].shown && !on.has(k)).sort((a, b) => els[a].slot - els[b].slot);
    for (const k of gone) {
      const e = els[k];
      e.shown = false; e.b.style.setProperty('--d', '0ms'); e.b.classList.remove('in', 'sweep');
      if (!e.corner) { // 下の行から順に、左の画面の外まで抜けきる。そのあと見えないまま右へもどしておく
        e.b.style.setProperty('--od', `${leaving * 40}ms`); e.b.classList.add('out'); leaving++;
        clearTimeout(e.outT);
        e.outT = setTimeout(() => { e.b.classList.add('snap'); e.b.classList.remove('out'); void e.b.offsetWidth; e.b.classList.remove('snap'); }, OUT_MS);
      }
    }
    // 新しく入るボタン：抜けるボタンがあれば抜けきってから、下の行から順に。ぜんぶ入りきるまで押せない
    const entering = Object.keys(els).filter((k) => on.has(k) && !els[k].shown).sort((a, b) => on.get(a)[0] - on.get(b)[0]);
    const wait = leaving ? EXIT_MS : 0, end = now + wait + 60 + Math.max(0, entering.length - 1) * 110 + 820;
    entering.forEach((k, i) => { els[k].delay = wait + 60 + i * 110; els[k].readyAt = end; });
    for (const [k, e] of Object.entries(els)) {
      const w = on.get(k);
      if (!w) continue;
      const [slot, c] = w, ready = c >= 1;
      if (slot !== e.slot) { if (e.shown) e.moved = now; e.slot = slot; e.b.style.setProperty('--slot', slot); }
      const q = Math.round(Math.min(1, c) * 20) / 20;
      if (q !== e.charge) { e.charge = q; e.b.style.setProperty('--c', q); }
      if (ready !== e.ready) {
        if (ready && e.shown && e.ready === false) sweep(e.b, 0); // たまりきった：光が走って押せるように
        e.ready = ready; e.b.classList.toggle('ready', ready);
        drawIcon(e.b.querySelector('canvas'), e.icon, !ready);
      }
      if (!e.shown) { // 下の行から順に、右から左へ
        e.shown = true;
        if (e.b.classList.contains('out')) { clearTimeout(e.outT); e.b.classList.add('snap'); e.b.classList.remove('out'); void e.b.offsetWidth; e.b.classList.remove('snap'); }
        const d = e.delay;
        requestAnimationFrame(() => { e.b.classList.add('in'); sweep(e.b, d); });
      }
    }
  }
  // 列のはばを、いちばん長いことばに合わせる（どの行も左のはしがそろう）。フォントを読んだあとと画面の大きさが変わった時に
  function fit() {
    let w = 0;
    for (const e of Object.values(els)) {
      const tw = e.b.querySelector('.txt').offsetWidth;
      if (e.corner) { if (tw) e.b.style.width = `calc(var(--dock-r) + ${Math.ceil(tw + 12)}px)`; } // 上の壁のボタンは自分のことばの はばだけ（12/10：列のはばで上の壁の大半をおおっていた）
      else w = Math.max(w, tw);
    }
    if (w) root.style.setProperty('--colw', `${Math.ceil(w + 12)}px`);
  }
  document.fonts?.load('17px "Stick Hoshi"', '集める').then(fit, fit);
  // 12/14（Codex の助言 U1・art-irai#843・しょーくんがえらんだ）：親のボタンを はじめて押した時だけ、
  // 親の行から光の幹がのび、中のボタンの線へ枝分かれする（ことば・数字は足さない）。中のボタンが入ってくる間あいに合わせる
  function branch(from, slots) {
    if (!slots.length || from == null || from < 0) return;
    const top = Math.max(...slots), base = Math.min(from, ...slots), w = document.createElement('div');
    w.className = 'branch';
    const trunk = document.createElement('i');
    trunk.className = 'trunk';
    trunk.style.cssText = `--s:${base};--n:${top - base}`;
    w.appendChild(trunk);
    [...slots].sort((a, b) => a - b).forEach((sl, i) => {
      const t = document.createElement('i');
      t.className = 'twig';
      t.style.cssText = `--s:${sl};--d:${EXIT_MS + 380 + i * 110}ms`;
      w.appendChild(t);
    });
    root.appendChild(w);
    setTimeout(() => w.remove(), EXIT_MS + 380 + slots.length * 110 + 1600);
  }
  const slotOf = (k) => (els[k] && els[k].shown ? els[k].slot : -1);
  // 12/15（Codex の助言 U2・art-irai#849）：はじめの集めるの段（0〜3）。線のにじみが段ごとに広がる・go のときは光の筋と強い光を1回
  function glint(k, st, go) {
    const e = els[k];
    if (!e) return;
    e.b.style.setProperty('--st', st);
    if (!go || !e.shown) return;
    sweep(e.b, 0); e.b.classList.remove('step'); void e.b.offsetWidth; e.b.classList.add('step');
  }
  // 12/15 案内（guide.js）：ボタンを指す（光が ゆっくり脈うつ）。null で やめる・押すと消える
  function point(k) { for (const [key, e] of Object.entries(els)) e.b.classList.toggle('point', key === k); }
  return { update, fit, branch, slotOf, glint, point };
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
