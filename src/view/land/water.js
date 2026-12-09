// 水面（毎こま）：空と山がさかさに映る（波でゆれる・遠いほどよく映る）・さざ波の筋・太陽の光の道とまたたき
// ふしぎな石の星の湖と、めったに出ない「光る湖」は、星ごとの色でうっすら光る（夜ほど目立つ）。凍った湖は terrain.js の氷
import { dither } from '../planet.js';
import { K } from './terrain.js';

// g は地形（横に広い）、cam で画面の x へ
export function drawWater(b, g, cam, L, model, sun, t, info) {
  const W = b.W, GW = g.W, HZ = g.HZ, d = b.d, wc = model.water.col, glow = model.water.glow, gc = model.water.glowCol || [90, 255, 220];
  const base = wc.map((c, j) => c * (L.amb[j] + L.key[j] * 0.62));
  const sx = sun.x == null || sun.elev < -0.05 ? null : sun.x * W, sun2 = L.key[0] > 0.08 && (info.sunVis ?? 1) > 0.05; // 山にかくれた太陽は、水に光の道を作らない
  const sm = g.smask;
  for (let n = 0; n < g.water.length; n++) {
    const gi = g.water[n];
    if (sm && sm[gi] === K.ICE) continue; // 冬に岸から凍った所（season.js）
    const y = (gi / GW) | 0, z = g.z[gi], x = gi % GW - cam.M + cam.shift(0.35 + 0.65 * z);
    if (x < 0 || x >= W) continue;
    const i = y * W + x;
    const wob = Math.round(Math.sin(y * 0.9 + t * 1.5 + x * 0.04) * (0.5 + z * 1.6));
    const ry = Math.max(0, Math.min(HZ - 1, Math.round(HZ - (y - HZ) * 1.7))), rx = Math.max(0, Math.min(W - 1, x + wob));
    const so = (ry * W + rx) * 4, o = i * 4, fres = 0.68 - z * 0.38;
    let r = base[0] + (d[so] - base[0]) * fres, gg = base[1] + (d[so + 1] - base[1]) * fres, bb = base[2] + (d[so + 2] - base[2]) * fres;
    // さざ波：ゆっくり流れる明るい筋（網の目でまばらに）
    const rip = Math.sin(x * 0.42 + (y >> 1) * 2.3 + t * (1.2 + z) + Math.sin(y * 0.37) * 3);
    if (rip > 0.9 && dither(x, y) > 0) { r += 26; gg += 30; bb += 34; } else if (rip < -0.93) { r *= 0.86; gg *= 0.88; bb *= 0.9; }
    // 太陽の光の道（日が低いほど太く、またたく）
    if (sx != null && sun2) {
      const w = 1 + z * 6 + (1 - Math.min(1, sun.elev * 2)) * 6, dx = Math.abs(x - sx + Math.sin(y * 0.6 + t) * 1.5);
      if (dx < w && Math.sin(x * 1.7 + y * 2.9 + t * 4) > 0.72 - (1 - dx / w) * 0.45) {
        const k = (0.55 + 0.45 * L.twi) * (info.sunVis ?? 1); r += L.key[0] * 110 * k; gg += L.key[1] * 104 * k; bb += L.key[2] * 90 * k;
        if (dx < w * 0.4 && (x + y + Math.floor(t * 3)) % 7 === 0 && info.lights.length < 50) info.lights.push([x, y, '255,236,200', 2, 0.35 * L.key[1]]);
      }
    }
    // 光る湖
    if (glow) { const k = glow * (0.25 + 0.75 * L.night) * (0.7 + 0.3 * Math.sin(t * 0.8 + x * 0.1 + y * 0.2)) * 0.48; r += gc[0] * k; gg += gc[1] * k; bb += gc[2] * k; } // 星ごとの光る色
    d[o] = r; d[o + 1] = gg; d[o + 2] = bb;
  }
  if (glow && L.night > 0.3 && g.water.length) for (let k = 0; k < 10; k++) { const i = g.water[(k * 7919) % g.water.length]; info.lights.push([i % GW - cam.M, (i / GW) | 0, gc.join(','), 9, 0.12 * glow * L.night]); }
}
