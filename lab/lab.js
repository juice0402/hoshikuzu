// Phase A ドット絵ラボ（05 の 2）：生き物100体と親子・4こまの動き・文明ごとの建物・植物・ならべた景色
import { randomDNA, mutate, drawCreature, inspect, SIZE, FRAMES, motionOf, BODY_PLANS } from '../src/art/creature.js';
import { makeCulture, randomBuilding, drawBuilding, B_SIZE, FUNCTIONS } from '../src/art/building.js';
import { randomPlant, drawPlant, P_SIZE, PLANT_FORMS } from '../src/art/plant.js';
import { inspectPixels } from '../src/art/raster.js';
import { drawStrata, S_SIZE } from '../src/art/traces.js';
import { drawVehicle, V_W, V_H, VEHICLE_KINDS, VEHICLE_MATERIALS, VEHICLE_ENERGIES } from '../src/art/vehicle.js';

const $ = (id) => document.getElementById(id);
const scale = () => Number($('scale').value);
const seedBase = () => $('seed').value || 'hoshi';
const NAMES = {
  biped: '二足', quad: '四足', blob: '軟体', floater: '浮遊', plantoid: '植物状', crystal: '結晶',
  walk: '歩く', crawl: 'はう', float: 'ただよう', sway: 'ゆれる', pulse: '光る',
  home: '住まい', store: '倉', shrine: '祈りの塔', workshop: '工房', power: '発電', tower: '見張り',
  ground: '地上', underground: '地下', underwater: '水中', floating: '浮遊',
  stone: '石', fungus: '菌類', crystalB: '結晶', machine: '機械', shell: '殻',
  grass: '草', shrub: '低木', sapling: '若木', mushroom: 'きのこ', glowbulb: '発光草', kelp: '水草',
};
const jp = (k) => NAMES[k] || k;

// 色の役わりの配列 → canvas（整数倍・補間なし）
function paint(c, pixels, palette, px) {
  const n = pixels.length;
  if (c.width !== n) { c.width = n; c.height = n; }
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const col = palette[pixels[y][x]];
    if (!col) continue;
    const i = (y * n + x) * 4;
    img.data[i] = col[0]; img.data[i + 1] = col[1]; img.data[i + 2] = col[2]; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  c.style.width = c.style.height = `${px}px`;
  return c;
}

function cell(label, pixels, palette, px, ok, onClick) {
  const d = document.createElement('div');
  d.className = 'cell';
  if (!ok) d.classList.add('bad');
  const c = paint(document.createElement('canvas'), pixels, palette, px);
  const s = document.createElement('small');
  s.textContent = label;
  d.append(c, s);
  if (onClick) d.onclick = () => onClick();
  return d;
}

let bad = { creature: 0, building: 0, plant: 0 };
const showStat = () => { $('stat').textContent = `破綻 生き物${bad.creature}・建物${bad.building}・植物${bad.plant}`; };

// ---- 生き物 ----
function creatureCell(dna, onClick) {
  const { pixels, palette } = drawCreature(dna, 0);
  const ok = inspect(pixels).ok;
  return { el: cell(`${jp(dna.bodyPlan)} ${dna.seed}`, pixels, palette, SIZE * scale(), ok, onClick), ok };
}

function family(root) {
  const box = $('family');
  box.textContent = '';
  let gen = [root];
  for (let g = 0; g < 3; g++) {
    const row = document.createElement('div');
    row.className = 'row';
    gen.forEach((d) => row.append(creatureCell(d).el));
    box.append(row);
    gen = gen.flatMap((d) => [1, 2, 3].map((k) => mutate(d, k))).slice(0, 9);
  }
}

function runCreatures() {
  const grid = $('grid');
  grid.textContent = '';
  bad.creature = 0;
  for (let i = 0; i < 100; i++) {
    const dna = randomDNA(`${seedBase()}-${i}`);
    const { el, ok } = creatureCell(dna, () => { family(dna); $('family').scrollIntoView({ behavior: 'smooth' }); });
    if (!ok) bad.creature++;
    grid.append(el);
  }
  family(randomDNA(`${seedBase()}-0`));
}

// ---- 動き（体型ごとに4体・4こまをくり返す）----
let anim = [];
function runMotion() {
  const box = $('motion');
  box.textContent = '';
  anim = [];
  const byPlan = Object.fromEntries(BODY_PLANS.map((p) => [p, []]));
  for (let i = 0; i < 400 && Object.values(byPlan).some((a) => a.length < 4); i++) {
    const d = randomDNA(`${seedBase()}-m${i}`);
    if (byPlan[d.bodyPlan] && byPlan[d.bodyPlan].length < 4) byPlan[d.bodyPlan].push(d);
  }
  for (const plan of BODY_PLANS) {
    const h = document.createElement('h3');
    h.textContent = `${jp(plan)}（${jp(motionOf(byPlan[plan][0] || randomDNA(plan)))}）`;
    const row = document.createElement('div');
    row.className = 'grid';
    for (const dna of byPlan[plan]) {
      const { pixels, palette } = drawCreature(dna, 0);
      const el = cell(dna.seed, pixels, palette, SIZE * scale(), true);
      anim.push({ kind: 'creature', dna, canvas: el.querySelector('canvas'), cell: el });
      row.append(el);
    }
    box.append(h, row);
  }
  // 光合成（leaf）と警告色（warn）：同じ子に、新しいキーだけ足したもの
  const h = document.createElement('h3');
  h.textContent = '光合成（葉・光る膜）と警告色：もと／leaf 0.5／leaf 1／warn 0.6／warn 1／両方';
  const row = document.createElement('div');
  row.className = 'grid';
  for (const plan of BODY_PLANS) for (const add of [{}, { leaf: 0.5 }, { leaf: 1 }, { warn: 0.6 }, { warn: 1 }, { leaf: 0.8, warn: 0.9 }]) {
    const base = byPlan[plan][0];
    if (!base) continue;
    const dna = { ...base, ...add }, { pixels, palette } = drawCreature(dna, 0);
    const el = cell(Object.entries(add).map(([k, v]) => `${k}${v}`).join(' ') || jp(plan), pixels, palette, SIZE * scale(), inspect(pixels).ok);
    anim.push({ kind: 'creature', dna, canvas: el.querySelector('canvas'), cell: el });
    row.append(el);
  }
  box.append(h, row);
  // 体の部品（parts）：同じ子に部品を足したもの。前のキーはシミュレーションと同じにそろえる（種類ごとのいちばん大きい s）
  const h2 = document.createElement('h3');
  h2.textContent = '体の部品（parts）：もと／脚8本／体の目／2対の翼／尾3本／触手5本／角3本／とげ／甲羅／触角／えり／虫っぽく';
  const row2 = document.createElement('div');
  row2.className = 'grid';
  const P = (t, n, s, at, sym = 0) => ({ t, n, s, at, sym });
  const SETS = [['もと', []], ['脚8', [P('leg', 4, 0.7, 'mid', 1)]], ['体の目', [P('eye', 2, 0.7, 'mid', 1)]], ['翼2対', [P('wing', 2, 0.7, 'back', 1)]],
    ['尾3', [P('tail', 3, 0.7, 'tail')]], ['触手5', [P('tentacle', 5, 0.7, 'under')]], ['角3', [P('horn', 3, 0.7, 'head')]], ['とげ', [P('spike', 2, 0.6, 'back', 1)]],
    ['甲羅', [P('shell', 1, 0.8, 'back')]], ['触角', [P('antenna', 1, 0.9, 'head', 1)]], ['えり', [P('frill', 1, 0.8, 'head')]],
    ['虫', [P('leg', 3, 0.6, 'mid', 1), P('antenna', 1, 0.8, 'head', 1), P('shell', 1, 0.6, 'back'), P('wing', 2, 0.5, 'back', 1)]]];
  const KEY = { arm: 'armDev', leg: 'legDev', eye: 'eyeDev', wing: 'wingDev', tail: 'tailDev', tentacle: 'tentacleDev', fin: 'finDev', horn: 'hornDev' };
  for (const plan of BODY_PLANS) for (const [label, parts] of SETS) {
    const base = byPlan[plan][0];
    if (!base) continue;
    const dna = { ...base, ...(parts.length ? { parts } : {}) };
    for (const [t, k] of Object.entries(KEY)) { const s = Math.max(0, ...parts.filter((q) => q.t === t).map((q) => q.s)); if (s) dna[k] = s; }
    if (!['biped', 'quad'].includes(plan)) dna.legDev = 0;
    const { pixels, palette } = drawCreature(dna, 0), el = cell(label, pixels, palette, SIZE * scale(), inspect(pixels).ok);
    anim.push({ kind: 'creature', dna, canvas: el.querySelector('canvas'), cell: el });
    row2.append(el);
  }
  box.append(h2, row2);
}

// ---- 建物（4つの文明 × 役目ごと）----
function runBuildings() {
  const box = $('buildings');
  box.textContent = '';
  bad.building = 0;
  const px = B_SIZE * Math.max(1, scale() - 1);
  for (let k = 0; k < 4; k++) {
    const cul = makeCulture(`${seedBase()}-c${k}`);
    const h = document.createElement('h3');
    h.textContent = `文明 ${k + 1}：${jp(cul.material === 'crystal' ? 'crystalB' : cul.material)}${cul.floatTech ? '・浮く技術あり' : ''}${cul.hands === false ? '・手なし' : ''}`;
    const row = document.createElement('div');
    row.className = 'grid wide';
    for (let i = 0; i < 8; i++) {
      const b = randomBuilding(cul, `b${i}`, i < FUNCTIONS.length ? { fn: FUNCTIONS[i] } : {});
      const { pixels, palette } = drawBuilding(b, cul);
      const ok = inspectPixels(pixels).ok;
      if (!ok) bad.building++;
      row.append(cell(`${(b.functionTags || []).map(jp).join('・')}・${jp(b.foundation)}`, pixels, palette, px, ok));
    }
    box.append(h, row);
  }
}

// ---- 乗り物（建物のたなの下：種類 × エネルギー、素材は順に回す・4こまで動く）----
const V_JP = {
  cart: '車', boat: '舟', sub: '潜水艇', balloon: '気球', airship: '飛行船', crawler: 'はう車',
  fire: '火', electric: '電気', bio: '生き物', crystal: '結晶', geo: '地熱', sun: '太陽', tide: '潮', muscle: '力',
  stone: '石', shell: '殻', fungus: '菌類', wood: '木', metal: '金属', bone: '骨', silk: '糸', glass: 'ガラス', clay: '土', coral: 'サンゴ',
};
let vehicles = [], vFrame = 0;
function paintV(c, pixels, palette, k) { // 24×16（横長）用
  c.width = V_W; c.height = V_H;
  const ctx = c.getContext('2d'), img = ctx.createImageData(V_W, V_H);
  for (let y = 0; y < V_H; y++) for (let x = 0; x < V_W; x++) {
    const col = palette[pixels[y][x]], i = (y * V_W + x) * 4;
    if (col) { img.data[i] = col[0]; img.data[i + 1] = col[1]; img.data[i + 2] = col[2]; img.data[i + 3] = 255; }
  }
  ctx.putImageData(img, 0, 0);
  c.style.width = `${V_W * k}px`; c.style.height = `${V_H * k}px`;
}
function runVehicles() {
  const box = $('buildings'), h = document.createElement('h3'), k = Math.max(2, scale());
  h.textContent = '乗り物（種類 × エネルギー・素材は順に）';
  box.append(h);
  vehicles = [];
  VEHICLE_KINDS.forEach((kind, i) => {
    const row = document.createElement('div');
    row.className = 'grid wide';
    VEHICLE_ENERGIES.forEach((energy, j) => {
      const material = VEHICLE_MATERIALS[(i * 3 + j) % VEHICLE_MATERIALS.length], v = { kind, seed: `${seedBase()}-v${i}${j}`, opts: { material, energy, hue: (i * 60 + j * 25) % 360 } };
      const { pixels, palette } = drawVehicle(v.kind, v.seed, v.opts, 0);
      const d = document.createElement('div'), s = document.createElement('small');
      d.className = 'cell';
      if (!inspectPixels(pixels).ok) d.classList.add('bad');
      v.canvas = document.createElement('canvas');
      paintV(v.canvas, pixels, palette, k);
      s.textContent = `${V_JP[kind]}・${V_JP[material]}・${V_JP[energy]}`;
      d.append(v.canvas, s);
      row.append(d);
      vehicles.push(v);
    });
    box.append(row);
  });
}
setInterval(() => {
  vFrame++;
  for (const v of vehicles) {
    if (v.canvas.offsetParent === null) continue;
    const { pixels, palette } = drawVehicle(v.kind, v.seed, v.opts, vFrame % 4);
    paintV(v.canvas, pixels, palette, parseFloat(v.canvas.style.width) / V_W);
  }
}, 220);

// ---- 植物（形ごと＋惑星の色に寄せた段）----
function runPlants() {
  const box = $('plants');
  box.textContent = '';
  bad.plant = 0;
  const px = P_SIZE * scale() * 2;
  const rows = [['形ごと', {}], ['赤い惑星', { hue: 10 }], ['青い惑星', { hue: 200 }], ['紫の惑星', { hue: 280 }],
    ['とげ（evo.thorn 0.9）', { evo: { thorn: 0.9 } }], ['毒（evo.toxin 0.9）', { evo: { toxin: 0.9 } }], ['背の高さ（evo.tall 0.9）', { evo: { tall: 0.9 } }], ['ぜんぶ 0.7', { evo: { thorn: 0.7, toxin: 0.7, tall: 0.7 } }]];
  for (const [title, env] of rows) {
    const h = document.createElement('h3');
    h.textContent = title;
    const row = document.createElement('div');
    row.className = 'grid';
    for (let i = 0; i < 14; i++) {
      const dna = randomPlant(`${seedBase()}-p${title}${i}`, env);
      const { pixels, palette } = drawPlant(dna, 0);
      const ok = inspectPixels(pixels).ok;
      if (!ok) bad.plant++;
      const el = cell(dna.form === 'crystal' ? '結晶草' : jp(dna.form), pixels, palette, px, ok);
      anim.push({ kind: 'plant', dna, canvas: el.querySelector('canvas'), cell: el });
      row.append(el);
    }
    box.append(h, row);
  }
  // 地層の崖と化石（48×48）：層の数 2〜6
  const h = document.createElement('h3');
  h.textContent = '地層と化石（48×48・古い層ほど下）';
  const row = document.createElement('div');
  row.className = 'grid';
  const plans = ['blob', 'quad', 'plantoid', 'biped', 'floater', 'crystal'];
  for (let n = 2; n <= 6; n++) {
    const layers = Array.from({ length: n }, (_, i) => ({ plan: plans[(i + n) % 6], hue: (i * 67 + n * 30) % 360, size: ((i + n) % 4) / 3, n: 1 + ((i + n) % 3) }));
    const { pixels, palette } = drawStrata(`${seedBase()}-st${n}`, layers, { stone: [132, 124, 114], soil: [116, 86, 60] });
    row.append(cell(`${n}層`, pixels, palette, S_SIZE * scale(), inspectPixels(pixels).islands === 1));
  }
  box.append(h, row);
  void PLANT_FORMS;
}

// ---- ならべる：1つの文明の町（原寸の比のまま）----
function runScene() {
  const W = 320, H = 120, ground = 104;
  const c = $('scene');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0d1226'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#2a2f45'; ctx.fillRect(0, ground, W, H - ground);
  const cul = makeCulture(`${seedBase()}-c0`);
  const blit = (pixels, palette, x, y) => {
    for (let yy = 0; yy < pixels.length; yy++) for (let xx = 0; xx < pixels.length; xx++) {
      const col = palette[pixels[yy][xx]];
      if (col) { ctx.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`; ctx.fillRect(x + xx, y + yy, 1, 1); }
    }
  };
  for (let i = 0; i < 4; i++) {
    const b = randomBuilding(cul, `scene${i}`);
    const { pixels, palette } = drawBuilding(b, cul);
    blit(pixels, palette, 8 + i * 76, ground - B_SIZE + (b.foundation === 'floating' ? -8 : 0));
  }
  for (let i = 0; i < 12; i++) {
    const { pixels, palette } = drawPlant(randomPlant(`${seedBase()}-sp${i}`, { hue: cul.hue }), 0);
    blit(pixels, palette, 2 + i * 26, ground - P_SIZE);
  }
  for (let i = 0; i < 6; i++) {
    const dna = randomDNA(`${seedBase()}-s${i}`);
    const { pixels, palette } = drawCreature(dna, 0);
    blit(pixels, palette, 20 + i * 50, ground - 30);
  }
  c.style.maxWidth = `${W * 4}px`;
}

// ---- タブと動きのくり返し ----
let tab = 'creature';
function selectTab(t) {
  tab = t;
  document.querySelectorAll('#tabs button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === t)));
  document.querySelectorAll('main > section').forEach((s) => { s.hidden = s.id !== `tab-${t}`; });
}
$('tabs').onclick = (e) => { const t = e.target.dataset?.tab; if (t) selectTab(t); };

let frame = 0;
setInterval(() => {
  frame++;
  for (const a of anim) {
    if (a.cell.offsetParent === null) continue; // 見えていないたなは描かない
    const f = a.kind === 'creature' ? frame % FRAMES : Math.floor(frame / 2) % 2;
    const { pixels, palette } = a.kind === 'creature' ? drawCreature(a.dna, f) : drawPlant(a.dna, f);
    paint(a.canvas, pixels, palette, parseFloat(a.canvas.style.width));
  }
}, 220);

function runAll() {
  anim = [];
  runCreatures();
  runMotion();
  runBuildings();
  runVehicles();
  runPlants();
  runScene();
  showStat();
}
$('go').onclick = runAll;
$('scale').onchange = runAll;
runAll();
