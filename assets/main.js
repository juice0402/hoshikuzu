// 最初の5分（05 の Phase C）と観測の窓（Phase D の入口）
// 暗い宇宙 → 集める → 引き寄せる（自動）→ 材料をえらぶ → 惑星の誕生 → 降りる → 窓から観測（温める・冷やす・雨）
// 説明の画面は出さない。数字も出さない（年数・星屑の数・かかる量）。ボタンは絵＋短いことば（src/view/ui.js）
// セーブのキーは hoshikuzu.v1（前の形 {dust, auto} から移しかえる）
import { makeRng } from '../src/core/rng.js';
import { createUniverse, act, step, view, catchUp, canAct } from '../src/sim/world.js';
import { makeBuffer, clear, px, present, mix } from '../src/view/pixels.js';
import { drawPlanet, makeNoise } from '../src/view/planet.js';
import { drawWindow, drawShip, shipWall } from '../src/view/scene.js';
import { makeDock, makeToast, eventIcon } from '../src/view/ui.js';
import { drawIcon } from '../src/view/icons.js';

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
  const dpr = devicePixelRatio || 1;
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
  scale = Math.max(1, Math.floor(Math.min(cv.width / W, cv.height / H)));
  ox = Math.floor((cv.width - W * scale) / 2); oy = Math.floor((cv.height - H * scale) / 2);
  // ボタン（1行の文字と下線）の大きさと場所をゲームの画面（180×320）に合わせる。ドット絵の1ピクセルは画面の点の整数倍（にじまない）
  const u = scale / dpr, ip = Math.max(scale, Math.round(2 * dpr)) / dpr, pxs = Math.max(1, Math.round(dpr)) / dpr;
  const right = innerWidth - (ox + W * scale) / dpr, bottom = innerHeight - (oy + H * scale) / dpr;
  const st = document.documentElement.style;
  st.setProperty('--ip', `${ip}px`);
  st.setProperty('--px', `${pxs}px`);
  st.setProperty('--rowh', `${Math.round(Math.max(28, 14 * u))}px`); // 窓の下の壁に3行がおさまる高さ
  st.setProperty('--gap', `${Math.round(Math.max(2, u))}px`);
  st.setProperty('--dock-r', `${Math.round(right + 8 * u)}px`);
  // 縦長のスマホ：ゲームの画面の下にあまる所へ行を下げて、窓や惑星にかぶらないように（親指にも近い）
  st.setProperty('--dock-b', `${Math.max(16, Math.round(bottom * 0.5 + 4 * u))}px`);
  st.setProperty('--top', `${Math.round(oy / dpr + 6 * u)}px`);
  makeEdge();
}

// ---- 画面のふち：縦長のスマホで、ゲームの画面（180×320）の外も宇宙か船の壁でうめる（黒い帯を出さない）----
// ゲームのピクセルの格子にそろえて、まわりに広げたバッファに描く。座標はゲームの画面の左上が 0
let edge = null, ekx = 0, eky = 0, edgeMode = '';
const edgeStars = [];
function makeEdge() {
  ekx = Math.ceil(ox / scale); eky = Math.ceil(oy / scale); edgeMode = '';
  edge = ekx || eky ? makeBuffer(W + 2 * ekx, H + 2 * eky) : null;
  edgeStars.length = 0;
  if (!edge) return;
  const r = makeRng('sky', 'edge', edge.W, edge.H), n = Math.round((edge.W * edge.H) / 640); // ゲームの画面と同じこさ
  for (let i = 0; i < n; i++) edgeStars.push([r.int(0, edge.W - 1), r.int(0, edge.H - 1), r.range(0.25, 0.9), r.range(0, 6)]);
}
function drawEdge(inWindow, t) {
  if (!edge) return;
  if (inWindow) {
    if (edgeMode !== 'w') { clear(edge, [0, 0, 0]); for (let y = 0; y < edge.H; y++) for (let x = 0; x < edge.W; x++) px(edge, x, y, shipWall(x - ekx, y - eky)); edgeMode = 'w'; edge.ctx.putImageData(edge.img, 0, 0); }
  } else {
    if (edgeMode !== 's') { clear(edge, [4, 5, 11]); edgeMode = 's'; }
    for (const [x, y, a, ph] of edgeStars) px(edge, x, y, mix([4, 5, 11], [210, 220, 255], a * (0.7 + 0.3 * Math.sin(t * 1.3 + ph))));
    edge.ctx.putImageData(edge.img, 0, 0);
  }
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(edge.c, ox - ekx * scale, oy - eky * scale, edge.W * scale, edge.H * scale);
}
addEventListener('resize', resize); resize();

// ---- ボタン（原則3つまで・右からすっと入る）----
const parts = [];
const CX = 90, CY = 140; // 宇宙の景色のまんなか（星屑・惑星）
function burst(n) {
  const r = makeRng('burst', s.totalGathered, n);
  for (let i = 0; i < n; i++) parts.push({ a: r.range(0, Math.PI * 2), d: r.range(50, 85), t: 0 });
}
const pick = (choice) => { if (act(s, 'form', choice)) { formAt = performance.now(); save(); } };
const ACTIONS = {
  gather: { label: '集める', icon: 'gather', run: () => { act(s, 'gather'); burst(8); } },
  collector: { label: '引き寄せる', icon: 'collector', run: () => act(s, 'collector') },
  down: { label: '降りる', icon: 'down', run: () => { mode = 'window'; save(); } },
  rock: { label: '岩', icon: 'rock', kind: 'gold', run: () => pick('rock') },
  ice: { label: '氷', icon: 'ice', kind: 'gold', run: () => pick('ice') },
  mystic: { label: 'ふしぎな石', icon: 'mystic', kind: 'gold', run: () => pick('mystic') },
  warm: { label: '温める', icon: 'warm', run: () => act(s, 'warm') },
  cool: { label: '冷やす', icon: 'cool', run: () => act(s, 'cool') },
  rain: { label: '雨', icon: 'rain', run: () => act(s, 'rain') },
  back: { label: '宇宙へ', icon: 'back', kind: 'corner', run: () => { mode = 'space'; save(); } },
};
const dock = makeDock($('dock'), ACTIONS, (k) => ACTIONS[k].run());
addEventListener('resize', () => dock.fit());
drawIcon($('turn').querySelector('canvas'), 'turn'); // 横持ちのときの「縦にしてね」の絵
// いまの場面で出すボタン：[key, 右からの位置, たまり具合 0〜1]。たまり具合は星屑÷かかる量（数字では見せない）
function buttons(v) {
  const charge = (k) => Math.min(1, v.stardust / (k === 'collector' ? v.collectorCost : v.costs[k]));
  const want = [];
  if (mode === 'window' && v.planet) {
    ['rain', 'cool', 'warm'].forEach((k, i) => want.push([k, i, canAct(s, k) ? 1 : charge(k)]));
    want.push(['back', 0, 1]);
  } else if (!v.planet && v.canForm) {
    ['mystic', 'ice', 'rock'].forEach((k, i) => want.push([k, i, 1]));
  } else {
    let i = 0;
    if (v.planet) want.push(['down', i++, 1]);
    want.push(['gather', i++, 1]);
    // 引き寄せるは、はじめて手がとどいた時から出す（それまでは出さない）
    if (s.collectors > 0 || canAct(s, 'collector')) want.push(['collector', i++, canAct(s, 'collector') ? 1 : charge('collector')]);
  }
  dock.update(want);
}

// 宇宙では、画面のどこをさわっても星屑を集められる（さわった所から光が集まる）
cv.addEventListener('pointerdown', (e) => {
  if (mode === 'window' && s.planet) return;
  const dpr = devicePixelRatio || 1, bx = (e.clientX * dpr - ox) / scale, by = (e.clientY * dpr - oy) / scale;
  act(s, 'gather');
  const r = makeRng('tap', s.totalGathered, s.queue.length);
  const a = Math.atan2(by - CY, bx - CX), d = Math.hypot(bx - CX, by - CY);
  for (let i = 0; i < 5; i++) parts.push({ a: a + r.range(-0.25, 0.25), d: Math.max(20, d + r.range(-6, 6)), t: 0 });
});

// ---- できごとの知らせ（歴史に残るものを、絵だけの札で）----
const toast = makeToast($('toast'));
let seenHistory = s.history.length;
function news(v) {
  if (v.history.length === seenHistory) return;
  const fresh = v.history.slice(seenHistory);
  seenHistory = v.history.length;
  for (const ev of fresh.slice(-2)) { const icon = eventIcon(ev); if (icon) toast(icon); }
}

// ---- 宇宙の景色 ----
const starR = makeRng('sky', 'stars');
const stars = Array.from({ length: 90 }, () => [starR.int(0, W - 1), starR.int(0, H - 1), starR.range(0.25, 0.9), starR.range(0, 6)]);
let noise = null, noiseKey = '', formAt = 0;
function drawSpace(v, t) {
  clear(buf, [4, 5, 11]);
  for (const [x, y, a, ph] of stars) px(buf, x, y, mix([4, 5, 11], [210, 220, 255], a * (0.7 + 0.3 * Math.sin(t * 1.3 + ph))));
  const cx = CX, cy = CY;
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
  drawEdge(mode === 'window' && !!v.planet, t);
  present(buf, ctx, scale, ox, oy);
  buttons(v); news(v);
  requestAnimationFrame(frame);
}

// 起動：保存した景色を先に出し、留守のあいだの時間はそのあとで進める（上限あり・時計の逆行は無視）
requestAnimationFrame((now) => { prev = now; frame(now); setTimeout(() => { catchUp(s, Date.now() - last, 1000); save(); }, 50); });
setInterval(save, 5000);
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
