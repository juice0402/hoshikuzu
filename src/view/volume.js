// 音量（12/12）：上の壁の左の小さなスピーカー。さわると「音楽」「効果音」の2本の光の線（つまみ）が出る
// ほかの所をさわる・6秒さわらない と閉じる。両方 0 の時はスピーカーに ばつ。数字は出さない
import { drawIcon } from './icons.js';

export function makeVolume(btn, panel, sound) {
  const icon = btn.querySelector('canvas');
  const rows = [['music', '音楽', 'note'], ['se', '効果音', 'bell']];
  panel.innerHTML = rows.map(([k, label]) => `<label class="vr"><canvas width="16" height="16"></canvas><b>${label}</b><input type="range" min="0" max="100" step="1" data-k="${k}" aria-label="${label}"></label>`).join('');
  panel.querySelectorAll('canvas').forEach((c, i) => drawIcon(c, rows[i][2]));
  const inputs = [...panel.querySelectorAll('input')];
  let timer = 0;
  const paint = () => {
    const v = sound.vol;
    drawIcon(icon, v.music <= 0 && v.se <= 0 ? 'mute' : 'sound');
    for (const inp of inputs) { const x = Math.round(v[inp.dataset.k] * 100); if (+inp.value !== x) inp.value = x; inp.style.setProperty('--v', x / 100); }
  };
  const close = () => { clearTimeout(timer); panel.classList.remove('on'); btn.classList.remove('open'); };
  const keep = () => { clearTimeout(timer); timer = setTimeout(close, 6000); };
  const open = () => { paint(); panel.classList.add('on'); btn.classList.add('open'); keep(); };
  btn.addEventListener('click', () => { sound.unlock(); if (panel.classList.contains('on')) close(); else open(); });
  for (const inp of inputs) {
    inp.addEventListener('input', () => { sound.setVol(inp.dataset.k, inp.value / 100); paint(); keep(); });
    inp.addEventListener('change', () => { if (inp.dataset.k === 'se') sound.se('tap', true); }); // はなした時に 効果音の大きさを1回きかせる
  }
  // ほかの所をさわったら閉じる（つまみと スピーカーの上は別）
  addEventListener('pointerdown', (e) => { if (panel.classList.contains('on') && !panel.contains(e.target) && !btn.contains(e.target)) close(); }, true);
  paint();
  return { close, paint, get open() { return panel.classList.contains('on'); } };
}
