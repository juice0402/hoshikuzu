// 最初の5分（05 の Phase C）と観測の窓（Phase D の入口）
// 暗い宇宙 → 集める → 引き寄せる（自動）→ 材料をえらぶ → 惑星の誕生 → 降りる → 窓から観測（温める・冷やす・雨）
// 説明の画面は出さない。数字は星屑の数だけ。セーブのキーは hoshikuzu.v1（前の形 {dust, auto} から移しかえる）
import { makeRng } from '../src/core/rng.js';
import { createUniverse, act, step, view, catchUp, canAct } from '../src/sim/world.js';
import { makeBuffer, clear, px, present, mix } from '../src/view/pixels.js';
import { drawPlanet, makeNoise } from '../src/view/planet.js';
import { drawWindow, drawShip } from '../src/view/scene.js';

const SAVE_KEY = 'hoshikuzu.v1';
const W = 180, H = 320;
const cv = document.getElementById('sky'), ctx = cv.getContext('2d');
const buf = makeBuffer(W, H);
const $ = (id) => document.getElementById(id);

// ---- セーブ・ロード ----
let s, mode = 'space', last = Date.now();
function load() {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch { raw = null; }
  if (raw && raw.universe && raw.universe.schemaVersion === 1) { s = raw.universe; mode = raw.mode || 'space'; last = raw.last || Date.now(); return; }
  s = createUniverse(`u${Date.now().toString(36)}`);
  if (raw && typeof raw.dust === 'number') { // 前の形からの移しかえ
    s.stardust = Math.floor(raw.dust); s.totalGathered = Math.floor(raw.dust); s.collectors = raw.auto > 0 ? 1 : 0;
    last = raw.last || Date.now();
  }
}
function save() {
  last = Date.now();
  try { localStorage.setItem(SAVE_KEY, JSON.stringify({ v: 1, universe: s, mode, last })); } catch { /* 容量がいっぱいでも遊びは止めない */ }
}
load();

// ---- 画面の大きさ（整数倍・まんなか寄せ）----
let scale = 1, ox = 0, oy = 0;
function resize() {
  cv.width = innerWidth * devicePixelRatio; cv.height = innerHeight * devicePixelRatio;
  scale = Math.max(1, Math.floor(Math.min(cv.width / W, cv.height / H)));
  ox = Math.floor((cv.width - W * scale) / 2); oy = Math.floor((cv.height - H * scale) / 2);
}
addEventListener('resize', resize); resize();

// ---- ボタン（原則3つまで）----
const parts = [];
function burst(n) {
  const r = makeRng('burst', s.totalGathered, n);
  for (let i = 0; i < n; i++) parts.push({ a: r.range(0, Math.PI * 2), d: r.range(50, 85), t: 0 });
}
const ACTIONS = {
  gather: ['集める', () => { act(s, 'gather'); burst(8); }],
  collector: ['引き寄せる', () => act(s, 'collector')],
  down: ['降りる', () => { mode = 'window'; save(); }],
  warm: ['温める', () => act(s, 'warm')],
  cool: ['冷やす', () => act(s, 'cool')],
  rain: ['雨', () => act(s, 'rain')],
};
let shownKeys = '';
function buttons(v) {
  let keys;
  if (mode === 'window' && v.planet) keys = ['warm', 'cool', 'rain'];
  else if (!v.planet) keys = v.totalGathered >= 10 ? ['gather', 'collector'] : ['gather'];
  else keys = ['gather', 'collector', 'down'];
  const k = keys.join();
  if (k !== shownKeys) {
    shownKeys = k;
    $('buttons').innerHTML = keys.map((a) => `<button data-a="${a}">${ACTIONS[a][0]}<small></small></button>`).join('');
  }
  for (const btn of $('buttons').children) {
    const a = btn.dataset.a, cost = a === 'collector' ? v.collectorCost : v.costs[a];
    btn.querySelector('small').textContent = cost ? `星屑 ${cost}` : '';
    btn.disabled = ['collector', 'warm', 'cool', 'rain'].includes(a) && !canAct(s, a);
  }
  $('pick').hidden = !v.canForm || !!v.planet;
  $('back').hidden = mode !== 'window';
}
$('buttons').onclick = (e) => { const b = e.target.closest('button'); if (b && !b.disabled) ACTIONS[b.dataset.a][1](); };
$('pick').onclick = (e) => { const b = e.target.closest('button'); if (b && act(s, 'form', b.dataset.pick)) { formAt = performance.now(); save(); } };
$('back').onclick = () => { mode = 'space'; save(); };

// ---- できごとの一文（歴史に残るものだけ）----
let seenHistory = s.history.length, newsUntil = 0;
function news(v) {
  if (v.history.length !== seenHistory) {
    seenHistory = v.history.length;
    $('news').textContent = v.history[v.history.length - 1].text;
    newsUntil = performance.now() + 7000;
  }
  $('news').style.opacity = performance.now() < newsUntil ? 1 : 0;
  $('title').textContent = v.planet ? `${v.planet.name}・${v.planet.age.toLocaleString('ja-JP')}万年` : '';
}

// ---- 宇宙の景色 ----
const starR = makeRng('sky', 'stars');
const stars = Array.from({ length: 90 }, () => [starR.int(0, W - 1), starR.int(0, H - 1), starR.range(0.25, 0.9), starR.range(0, 6)]);
let noise = null, noiseKey = '', formAt = 0;
function drawSpace(v, t) {
  clear(buf, [4, 5, 11]);
  for (const [x, y, a, ph] of stars) px(buf, x, y, mix([4, 5, 11], [210, 220, 255], a * (0.7 + 0.3 * Math.sin(t * 1.3 + ph))));
  const cx = 90, cy = 140;
  if (!v.planet) {
    const R = Math.min(26, 2 + Math.sqrt(v.totalGathered) * 0.95);
    for (let y = -R * 2; y <= R * 2; y++) for (let x = -R * 2; x <= R * 2; x++) {
      const d = Math.sqrt(x * x + y * y);
      if (d > R * 2) continue;
      const edge = (x + y) & 1; // 市松でにじませる
      const col = d < R * 0.45 ? [255, 246, 224] : d < R ? [255, 206, 150] : d < R * 1.5 ? (edge ? [120, 110, 220] : null) : (edge && d < R * 1.7 ? [50, 50, 120] : null);
      if (col) px(buf, cx + x, cy + y, col);
    }
  } else {
    const key = `${s.seed}:${v.planet.name}`;
    if (key !== noiseKey) { noise = makeNoise(key); noiseKey = key; }
    const grow = Math.min(1, (performance.now() - formAt) / 2500);
    const R = Math.round(40 * (formAt ? grow : 1));
    if (R > 1) drawPlanet(buf, v.planet, noise, cx, cy, R, t * 0.01, v.civs.filter((c) => c.state === 'alive').length);
  }
  for (let i = 0; i < Math.min(v.collectors, 12); i++) {
    const a = t * (0.6 + i * 0.07) + i * 2.1, rr = (v.planet ? 52 : 34) + i * 3;
    px(buf, cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.45, [180, 200, 255]);
  }
  for (const p of parts) { const d = p.d * (1 - p.t); px(buf, cx + Math.cos(p.a) * d, cy + Math.sin(p.a) * d, mix([220, 230, 255], [4, 5, 11], p.t)); }
}

// ---- くり返し：シミュレーションは固定の tick、描画は毎こま ----
let acc = 0, prev = performance.now();
function frame(now) {
  const dt = Math.min(0.25, (now - prev) / 1000); prev = now;
  const young = s.planet && s.tick - s.planet.formedAt < 600; // 生まれたての星は5倍速（最初の5分で命まで）
  acc += dt * (young ? 5 : 1);
  let n = 0;
  while (acc >= 1 && n < 50) { step(s); acc -= 1; n++; }
  for (const p of parts) p.t += dt * 1.8;
  while (parts.length && parts[0].t >= 1) parts.shift();
  const v = view(s), t = now / 1000;
  if (mode === 'window' && v.planet) { clear(buf, [0, 0, 0]); drawWindow(buf, v, t, s.seed); drawShip(buf); }
  else drawSpace(v, t);
  ctx.fillStyle = '#04050b'; ctx.fillRect(0, 0, cv.width, cv.height);
  present(buf, ctx, scale, ox, oy);
  $('dust').textContent = (v.stardust + s.queue.filter((q) => q.type === 'gather').length).toLocaleString('ja-JP'); // 押した分はすぐ見せる
  buttons(v); news(v);
  requestAnimationFrame(frame);
}

// 起動：保存した景色を先に出し、留守のあいだの時間はそのあとで進める（上限あり・時計の逆行は無視）
requestAnimationFrame((now) => { prev = now; frame(now); setTimeout(() => { catchUp(s, Date.now() - last, 1000); save(); }, 50); });
setInterval(save, 5000);
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
