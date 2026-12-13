// 空に浮く島（浮遊鉱石が多い星）：上に草、下は岩のしずく形、根が垂れ、浮遊鉱石が光る。ゆっくり上下にゆれる
// めったに出ない「浮かぶ岩の島」（islandStyle 'rock'）：大きなごつごつの岩だけの島・水のある星は細い滝がこぼれる
// 形は惑星ごとに1回（奥行きで大きさを決めて、その大きさで描く）。色は毎こま光をかける
import { makeRng } from '../../core/rng.js';
import { mix } from '../pixels.js';
import { dither } from '../planet.js';
import { scaleAt } from './things.js';

const GRASS = 1, GRASS_D = 2, ROCK_L = 3, ROCK = 4, ROCK_D = 5, ROOT = 6, GEM = 7;
export function makeIslands(model, GW, HZ) { const it = makeIslandsSteps(model, GW, HZ); let r; do r = it.next(); while (!r.done); return r.value; }
export function* makeIslandsSteps(model, GW, HZ) { // 島1つごとに一休み（はじめの地形づくり＝scene.js の boot）
  const n = model.terrain.floatIslands, r = makeRng('land-islands', model.fixed.terrainSeed), out = [], rock = model.terrain.islandStyle === 'rock';
  for (let k = 0; k < n; k++) {
    if (k) yield;
    const z = 0.3 + r.next() * 0.45, sc = scaleAt(z), w = Math.max(10, Math.round(r.range(34, 56) * (rock ? r.range(1, 1.45) : 1) * sc)), h = Math.round(w * r.range(0.55, 0.8) * (rock ? 1.15 : 1));
    const grid = Array.from({ length: h }, () => new Array(w).fill(0)), top = Math.max(2, Math.round(h * 0.18));
    // 岩の島は上がとがった岩山：大きな峰1つ＋小さな岩2つ（同じ高さの峰を2つにするとハートの形になるので）
    const pk = rock ? [[r.range(0.35, 0.65), r.range(0.3, 0.45), 1], [r.range(0.1, 0.3), r.range(0.1, 0.18), r.range(0.35, 0.55)], [r.range(0.7, 0.9), r.range(0.1, 0.18), r.range(0.3, 0.5)]] : [];
    const jag = Array.from({ length: w }, (_, x) => { if (!rock) return 0; const u = x / w, p = Math.max(...pk.map(([c, s2, ht]) => (1 - Math.abs(u - c) / s2) * ht)); return Math.round(h * 0.4 * (1 - Math.max(0, p))) + (r.next() < 0.3 ? 1 : 0); });
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const u = (x - w / 2 + 0.5) / (w / 2), v = y / h;
      const half = v < 0.2 ? 1 - ((0.2 - v) / 0.2) ** 2 * 0.15 : (1 - (v - 0.2) / 0.8) ** 0.9; // 上は平ら、下へしずく形
      if (Math.abs(u) > half + (r.next() - 0.5) * (rock ? 0.3 : 0.12) || y < jag[x]) continue;
      grid[y][x] = y < top && !rock ? (y === 0 || r.next() < 0.2 ? GRASS : GRASS_D) : u < -0.3 ? ROCK_L : u > 0.35 ? ROCK_D : ROCK;
      if (y >= top && r.next() < (rock ? 0.015 : 0.05)) grid[y][x] = GEM;
    }
    for (let j = 0; j < Math.max(2, Math.round(w / 6)); j++) { // 垂れる根
      let x = r.int(Math.round(w * 0.25), Math.round(w * 0.75)), y = h - 1;
      while (y > 0 && !grid[y][x]) y--;
      for (let k2 = 0, len = r.int(2, Math.max(3, Math.round(h * 0.4))); k2 < len && y + k2 + 1 < h; k2++) if (!grid[y + k2 + 1][x]) grid[y + k2 + 1][x] = ROOT;
    }
    if (rock && model.ground.vegNear > 0.08) for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) if (grid[y][x]) { if (r.next() < 0.6) grid[y][x] = GRASS_D; break; } // 峰にうすくコケ
    const fall = rock && model.water.cover > 0.02 && model.water.frozen < 0.45 && r.next() < 0.7 ? r.int(Math.round(w * 0.3), Math.round(w * 0.7)) : -1; // 滝の場所
    out.push({ gx: r.int(0, GW - w), alt: r.range(0.18, 0.6), z, w, h, grid, ph: r.range(0, 6.3), fall });
  }
  return out.sort((a, b) => a.z - b.z);
}

// 12/13 その2：いまの窓に描いた島の たての はんい（写すの切り方＝share.js の cropTop）
export const islandsNow = [];
export function drawIslands(b, islands, cam, model, L, HZ, t, info) {
  islandsNow.length = 0;
  if (!islands.length) return;
  const G = model.ground, T = model.terrain, lit = (c, lam) => [0, 1, 2].map((j) => c[j] * (L.amb[j] + L.key[j] * lam));
  const haze = (c, z) => mix(c, L.hazeC, Math.min(0.7, model.sky.haze * (1 - z) * 0.7));
  for (const s of islands) {
    const pal = [null, lit(G.grass, 1), lit(G.grassLo, 0.8), lit(T.stone, 0.9), lit(T.stone, 0.55), lit(mix(T.stone, [30, 24, 40], 0.35), 0.3), lit([96, 74, 58], 0.4), [200, 170, 255]].map((c) => c && haze(c, s.z));
    const x0 = cam.x(s.gx, s.z), y0 = Math.round(HZ - s.alt * HZ * 1.1 * (0.5 + s.z) + Math.sin(t * 0.5 + s.ph) * 2 * scaleAt(s.z) - s.h);
    if (x0 + s.w > 0 && x0 < b.W) islandsNow.push({ y0, y1: y0 + s.h, kind: 'is', lid: null });
    for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
      const v = s.grid[y][x], X = x0 + x, Y = y0 + y;
      if (!v || X < 0 || Y < 0 || X >= b.W || Y >= b.H) continue;
      let c = pal[v];
      if (v >= ROCK_L && v <= ROCK_D && dither(X, Y) > 0.3) c = mix(c, pal[ROCK_D], 0.3); // 岩のざらつき
      const o = (Y * b.W + X) * 4; b.d[o] = c[0]; b.d[o + 1] = c[1]; b.d[o + 2] = c[2];
      if (v === GEM && info.lights.length < 50) info.lights.push([X, Y, '190,160,255', 2.5, 0.25 + 0.3 * L.night]);
    }
    if (s.fall >= 0) { // 細い滝：島のいちばん下から、下へ流れる筋（下ほどうすく、しぶきに）
      let yb = s.h - 1;
      while (yb > 0 && !s.grid[yb][s.fall]) yb--;
      const wc = lit(mix(model.water.col, [255, 255, 255], 0.45), 0.9), len = Math.round((HZ - y0 - yb) * 0.75), X = x0 + s.fall, ff = Math.floor(t * 18);
      for (let k = 1; k < len; k++) {
        const Y = y0 + yb + k;
        if (X < 0 || X >= b.W || Y < 0 || Y >= b.H || (k > len * 0.7 && (k + ff) & 1)) continue;
        const o = (Y * b.W + X) * 4, a = (k + ff) % 5 < 2 ? 0.9 : 0.55;
        b.d[o] += (wc[0] - b.d[o]) * a; b.d[o + 1] += (wc[1] - b.d[o + 1]) * a; b.d[o + 2] += (wc[2] - b.d[o + 2]) * a;
      }
    }
  }
}
