// コロニーの窓から見た地上（04 の 7 のレイヤー順）：空・天体 → 遠い山 → 地面と水 → 植物 → 生き物・建物（奥から） → 光・天気
// b は窓の内がわだけの画面（大きさは画面しだい）。窓わくと部屋は room.js
// しくみの状態（view）を読むだけ。景色の設計図（land/model.js）→ とっておく背景（land/terrain.js）→ 毎こまの物（空・水・物）
// 光の層（なめらか）は drawWindowGlow（land/glow.js）
import { landModel } from './land/model.js';
import { dayPhase, sunAt, lightAt, drawSkyBodies, makeClouds, drawClouds } from './land/sky.js';
import { buildLand, lightLand } from './land/terrain.js';
import { drawWater } from './land/water.js';
import { drawThings } from './land/things.js';
import { drawLandGlow } from './land/glow.js';
import { skyBodies } from './space.js';

let geo = null, lit = null, litKey = '', clouds = null, cloudKey = '';

// opts：now（時計の ms）・phase（時間帯 0〜1 を決めて見たい時）
export function drawWindow(b, v, t, seed, opts = {}) {
  const model = landModel(v, seed);
  if (!geo || geo.key !== `${model.key}|${b.W}x${b.H}`) { geo = buildLand(model, b.W, b.H); lit = new Uint8ClampedArray(b.W * b.H * 4); litKey = ''; }
  const phase = opts.phase ?? dayPhase(opts.now ?? Date.now(), model), sun = sunAt(phase), L = lightAt(model, sun);
  // 背景の光は、時間が 1/240 日（3秒）進むたびにぬりなおす
  const k = `${geo.key}|${Math.floor(phase * 240)}`;
  if (k !== litKey) { lightLand(geo, model, lightAt(model, sun), lit); litKey = k; }
  b.d.set(lit);
  const info = { W: b.W, H: b.H, HZ: geo.HZ, L, model, sun, phase, t, lights: [], moons: [] };
  info.moons = drawSkyBodies(b, geo, model, L, sun, skyBodies(`${seed}:${v.planet.name}`), t);
  if (cloudKey !== `${model.key}|${b.W}`) { clouds = makeClouds(model, b.W, geo.HZ); cloudKey = `${model.key}|${b.W}`; }
  drawClouds(b, geo, clouds, L, model, t);
  drawWater(b, geo, L, model, sun, t, info);
  // 溶岩のすじ（とても熱い星）
  for (const [x, y] of geo.emit) { const o = (y * b.W + x) * 4, f = 0.75 + 0.25 * Math.sin(t * 2 + x * 0.3); b.d[o] = 255 * f; b.d[o + 1] = 110 * f; b.d[o + 2] = 40; if ((x + y) % 5 === 0 && info.lights.length < 60) info.lights.push([x, y, '255,110,40', 3, 0.3]); }
  drawThings(b, geo, model, v, L, sun, t, info);
  // 汚れ：茶色いもや（網の目）
  const smog = model.smog;
  if (smog > 0.15) for (let y = 0; y < b.H; y += 2) for (let x = (y >> 1) & 1; x < b.W; x += 2) { const o = (y * b.W + x) * 4, a = smog * 0.35; b.d[o] += (120 - b.d[o]) * a; b.d[o + 1] += (108 - b.d[o + 1]) * a; b.d[o + 2] += (88 - b.d[o + 2]) * a; }
  return info;
}

export function drawWindowGlow(ctx, info) { drawLandGlow(ctx, info); }
