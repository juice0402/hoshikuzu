// Phase B シミュレーションラボ（05 の 3・03 の 9 開発者の観測）：時間倍率・seed・操作の記録・推移・系統・死因・文明
import { createUniverse, act, step, view } from '../src/sim/world.js';
import { drawCreature, SIZE } from '../src/art/creature.js';

const $ = (id) => document.getElementById(id);
const JP = { ice: '氷', rock: '岩', mystic: 'ふしぎな石', biped: '二足', quad: '四足', blob: '軟体', floater: '浮遊', plantoid: '植物状', crystal: '結晶', oxygen: '酸素', chemo: '化学', plant: '草食', omni: '雑食', temp: '気温', air: '空気', habitat: '住む場所', food: '食べ物', grav: '重力', tox: '汚れ', shock: '急変', compete: '競争', stone: '石', shell: '殻', fungus: '菌', crystalM: '結晶', arms: '腕', tentacle: '触手', symbiosis: '共生' };
const jp = (k) => JP[k] ?? k;

const SERIES = [
  ['気温', (v) => v.planet.temperature, (x) => `${x.toFixed(1)}°`],
  ['酸素の割合', (v) => v.planet.o2ratio, (x) => `${Math.round(x * 100)}%`],
  ['二酸化炭素', (v) => v.planet.co2, (x) => x.toFixed(2)],
  ['水の広さ', (v) => v.planet.liquidCover, (x) => `${Math.round(x * 100)}%`],
  ['植物', (v) => v.planet.plant, (x) => x.toFixed(2)],
  ['生き物の数', (v) => v.lineages.reduce((a, l) => a + l.pop, 0), (x) => Math.round(x).toLocaleString('ja-JP')],
  ['系統の数', (v) => v.lineages.length, (x) => String(x)],
  ['汚れ', (v) => v.planet.pollution, (x) => x.toFixed(3)],
];
let s, hist;

function make() {
  s = createUniverse($('seed').value || 'hoshi');
  for (let i = 0; i < 160; i++) { act(s, 'gather'); step(s); }
  act(s, 'form', $('choice').value);
  step(s);
  hist = SERIES.map(() => []);
  $('charts').innerHTML = SERIES.map(([name], i) => `<div class="chart"><small>${name}<b id="cv${i}"></b></small><canvas id="ch${i}" width="300" height="54"></canvas></div>`).join('');
  render();
}

function chart(i, vals) {
  const c = $(`ch${i}`), ctx = c.getContext('2d'), W = c.width, H = c.height;
  ctx.clearRect(0, 0, W, H);
  if (vals.length < 2) return;
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (hi - lo < 1e-6) { hi += 1; lo -= 1; }
  ctx.strokeStyle = '#7fa8ff'; ctx.lineWidth = 2; ctx.beginPath();
  vals.forEach((v, k) => { const x = (k / (vals.length - 1)) * (W - 4) + 2, y = H - 4 - ((v - lo) / (hi - lo)) * (H - 8); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
  ctx.stroke();
}

function sprite(dna) {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const { pixels, palette } = drawCreature(dna, 0);
  const ctx = c.getContext('2d'), img = ctx.createImageData(SIZE, SIZE);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const col = palette[pixels[y][x]]; if (!col) continue;
    const i = (y * SIZE + x) * 4; img.data.set([col[0], col[1], col[2], 255], i);
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

const esc = (t) => String(t).replace(/[&<>"']/g, (m) => `&#${m.charCodeAt(0)};`);
let lastLin = '';
function render() {
  const v = view(s), p = v.planet;
  $('tick').textContent = `t ${v.tick.toLocaleString('ja-JP')}・${v.phase}`;
  $('pname').textContent = `${p.name}（${jp(p.choice)}・重力 ${p.gravity.toFixed(2)}・光 ${p.light.toFixed(2)}・浮遊鉱石 ${p.floatMineral.toFixed(2)}・加熱 ${p.heatBias.toFixed(1)}）`;
  SERIES.forEach(([, f, fmt], i) => {
    const x = f(v);
    hist[i].push(x); if (hist[i].length > 300) hist[i].shift();
    $(`cv${i}`).textContent = fmt(x);
    chart(i, hist[i]);
  });
  $('regions').innerHTML = '<tr><th>地域</th><th>気温</th><th>植物</th><th>栄養</th><th>広さ</th></tr>' + p.regions.map((g) => `<tr><td>${g.name}</td><td>${g.temperature.toFixed(1)}</td><td>${g.plant.toFixed(2)}</td><td>${g.nutrient.toFixed(2)}</td><td>${Math.round(g.area * 100)}%</td></tr>`).join('');
  $('civs').innerHTML = v.civs.length ? '<tr><th>町</th><th>系統</th><th>状態</th><th>技術</th><th>建物</th><th>素材</th><th>手段</th><th>浮く</th></tr>' + v.civs.map((c) => `<tr><td>${c.id}</td><td>${c.lineageId}</td><td>${c.state === 'ruin' ? `遺跡 ${Math.round(c.ruin * 100)}%` : '生きている'}</td><td>${c.techLevel}</td><td>${c.buildings}</td><td>${jp(c.material === 'crystal' ? 'crystalM' : c.material)}</td><td>${jp(c.means)}</td><td>${c.floatTech ? 'はい' : ''}</td></tr>`).join('') : '<tr><td>まだない</td></tr>';
  $('lhead').textContent = `いまの系統 ${v.lineages.length}（いなくなった系統 ${v.extinctCount}）`;
  const key = v.lineages.slice(0, 8).map((l) => `${l.id}:${l.pop}`).join();
  if (key !== lastLin) {
    lastLin = key;
    const box = $('lineages'); box.textContent = '';
    for (const l of v.lineages.slice(0, 8)) {
      const g = l.genome, t = l.traits;
      const row = document.createElement('div'); row.className = 'lin';
      const info = document.createElement('div');
      info.innerHTML = `<b>${esc(l.id)}</b> ${jp(l.dna.bodyPlan)}・${l.pop.toLocaleString('ja-JP')}匹・${l.gen}代目${l.parentId ? `（親 ${esc(l.parentId)}）` : ''}<small>快適 ${g.tempCenter}°±${g.tempWidth}・${jp(g.respiration)}・${jp(g.diet)}・脳 ${g.brainPotential}・協調 ${g.cooperation}・共生 ${g.symbiosis}・操作 ${t.manipulation.toFixed(2)}・知性 ${t.sapience.toFixed(2)}・弱いところ ${jp(l.why)}</small>`;
      row.append(sprite(l.dna), info);
      box.append(row);
    }
  }
  $('events').innerHTML = v.events.slice().reverse().map((e) => `<li class="${e.major ? 'major' : ''}"><span class="t">${e.t}</span>${esc(e.text)}</li>`).join('');
  $('log').value = JSON.stringify(s.log.filter((a) => a.type !== 'gather').concat([{ gather: s.totalGathered }]));
}

document.querySelectorAll('[data-a]').forEach((b) => { b.onclick = () => { if ($('free').checked) s.stardust += 1000; act(s, b.dataset.a); }; });
$('make').onclick = make;

let acc = 0, prev = performance.now();
function loop(now) {
  const dt = Math.min(0.25, (now - prev) / 1000); prev = now;
  acc += dt * Number($('speed').value);
  const n = Math.min(Math.floor(acc), 400);
  acc -= Math.floor(acc);
  for (let i = 0; i < n; i++) step(s);
  if (n) render();
  requestAnimationFrame(loop);
}
make();
requestAnimationFrame(loop);
