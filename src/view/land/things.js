// 地上に置く物：植物（設計図ごとに場所を決める）・建物（文明ごと）・生き物（系統ごと・毎こま動く）
// どれも：光の色をかける → 遠いほどかすむ → 足もとに影（日が低いと長くのびる）→ 日の向きのふちが光る（輪郭の光）
// 光る色（生き物・植物の GLOW、建物の窓）は暗くしない。夜は窓あかりがともる
import { randomPlant, drawPlant } from '../../art/plant.js';
import { drawCreature, FRAMES } from '../../art/creature.js';
import { makeCulture, randomBuilding, drawBuilding, MATERIALS, B_ROLE } from '../../art/building.js';
import { ROLE } from '../../art/palette.js';
import { makeRng } from '../../core/rng.js';
import { mix } from '../pixels.js';
import { K } from './terrain.js';

const cache = new Map();
const memo = (k, f) => { if (!cache.has(k)) { if (cache.size > 900) cache.clear(); cache.set(k, f()); } return cache.get(k); };

// ---- 場所 ----
// その行で いちばん長い 地面（または水）の区間 [a, b]
function span(g, y, kinds) {
  return memo(`sp:${g.key}:${y}:${kinds}`, () => {
    let best = null, a = -1;
    for (let x = 0; x <= g.W; x++) {
      const ok = x < g.W && kinds.includes(g.mask[y * g.W + x]);
      if (ok && a < 0) a = x;
      if (!ok && a >= 0) { if (!best || x - a > best[1] - best[0]) best = [a, x - 1]; a = -1; }
    }
    return best;
  });
}
const rowOf = (g, z) => Math.min(g.H - 2, g.HZ + 2 + Math.round(z * (g.H - g.HZ - 3)));

function floraSlots(g, model) {
  return memo(`fl:${g.key}`, () => {
    const G = model.ground, r = makeRng('land-flora', model.fixed.floraSeed), out = [];
    if (G.vegNear < 0.03 && !G.crystals) return out;
    const env = model.flora, species = Array.from({ length: 6 }, (_, k) => randomPlant(`${model.fixed.floraSeed}-${k}`, env));
    if (G.crystals) species.push(randomPlant(`${model.fixed.floraSeed}-c`, { ...env, form: 'crystal' }));
    const n = Math.round(G.vegNear * 40) + 3 + Math.round(G.crystals * 5);
    for (let tries = 0; tries < n * 6 && out.length < n; tries++) {
      const z = 0.22 + 0.78 * r.next() ** 0.75, y = rowOf(g, z), x = r.int(0, g.W - 16);
      if (g.mask[y * g.W + x + 8] !== K.GROUND) continue;
      const k = G.crystals && r.next() < 0.35 ? species.length - 1 : Math.floor(((Math.sin(x * 0.05 + z * 3) + 1) / 2) * 5.99);
      out.push({ x, y, z, dna: species[k], ph: r.range(0, 6.3) });
    }
    return out;
  });
}

function buildingSlots(g, model, civs) {
  const sig = civs.map((c) => `${c.id}${c.state}${c.buildings}${c.floatTech ? 'f' : ''}${c.material}`).join(',');
  return memo(`bd:${g.key}:${sig}`, () => {
    const out = [], r = makeRng('land-town', model.fixed.terrainSeed);
    let k = 0;
    for (const c of civs.slice(-2)) {
      const material = MATERIALS.includes(c.material) ? c.material : MATERIALS[0];
      const cul = memo(`cul:${c.cultureSeed}:${material}:${c.floatTech}:${c.hands}`, () => makeCulture(c.cultureSeed, { material, floatTech: c.floatTech, hands: c.hands }));
      const n = c.state === 'ruin' ? 2 : Math.min(3, c.buildings);
      for (let i = 0; i < n; i++, k++) {
        const z = 0.06 + ((k * 0.29) % 0.3), y = rowOf(g, z), sp = span(g, y, [K.GROUND]);
        if (!sp || sp[1] - sp[0] < 40) continue;
        const x = Math.round(sp[0] + ((k * 0.618 + r.next() * 0.2) % 1) * (sp[1] - sp[0] - 48));
        const bd = memo(`bd:${c.cultureSeed}:${i}:${material}:${c.floatTech}`, () => { const d = randomBuilding(cul, `w${i}`); return { d, img: drawBuilding(d, cul) }; });
        out.push({ x, y, z, bd, ruin: c.state === 'ruin' ? 0.55 + c.ruin * 0.3 : 0, float: bd.d.foundation === 'floating', i });
      }
    }
    return out;
  });
}

// ---- 描く ----
// 光をかけた色の表（生き物・植物・建物の palette → 毎こま使う色）
function litPalette(pal, L, hz, glowRoles, ruin = 0) {
  return pal.map((c, role) => {
    if (!c) return c;
    if (glowRoles.includes(role)) return ruin ? mix(c, [60, 60, 70], 0.7) : c;
    let o = [0, 1, 2].map((j) => c[j] * (L.amb[j] + L.key[j] * 0.78));
    if (ruin) o = mix(o, [96, 98, 104], ruin);
    return mix(o, L.hazeC, hz);
  });
}
// 影：足もとから日の反対へのびる。地面と氷の上だけ
let shMark = null, shGen = 0;
function castShadow(b, g, img, x, y, L, flip, kind = 1) {
  const n = img.pixels.length, bottom = img.bottom ?? (img.bottom = lastRow(img.pixels));
  if (!shMark || shMark.length !== g.W * g.H) shMark = new Uint32Array(g.W * g.H);
  shGen++;
  const up = Math.min(1, L.key[1] * 1.3), shx = -L.dir * (0.4 + 1.8 * (1 - up)) * up, shy = 0.18 + 0.2 * up, base = y + bottom;
  const dark = 0.5 + 0.25 * (1 - up) + 0.2 * L.night;
  for (let yy = 0; yy <= bottom; yy++) for (let xx = 0; xx < n; xx++) {
    if (!img.pixels[yy][flip ? n - 1 - xx : xx]) continue;
    const h = bottom - yy, X = Math.round(x + xx + h * shx), Y = Math.round(base - h * shy * kind);
    if (X < 0 || Y < 0 || X >= g.W || Y >= g.H) continue;
    const i = Y * g.W + X, m = g.mask[i];
    if ((m !== K.GROUND && m !== K.ICE && m !== K.WATER) || shMark[i] === shGen) continue;
    shMark[i] = shGen;
    const o = i * 4; b.d[o] *= dark; b.d[o + 1] *= dark; b.d[o + 2] *= dark * 1.05 + 0.02;
  }
}
function lastRow(px) { for (let y = px.length - 1; y >= 0; y--) if (px[y].some((v) => v)) return y; return px.length - 1; }
// 絵を置く（左上 x, y）。rim：日の向きのふちを光らせる。water：水につかる（下を水の色に）
function blit(b, g, img, pal, x, y, flip, L, rim, waterY = Infinity, wcol = null) {
  const n = img.pixels.length, d = b.d, side = L.dir > 0.15 ? 1 : L.dir < -0.15 ? -1 : 0, rk = rim ? (0.35 + L.twi * 0.9) * Math.abs(L.dir) : 0;
  for (let yy = 0; yy < n; yy++) {
    const Y = y + yy;
    if (Y < 0 || Y >= g.H) continue;
    const row = img.pixels[yy];
    for (let xx = 0; xx < n; xx++) {
      const v = row[flip ? n - 1 - xx : xx];
      if (!v || !pal[v]) continue;
      const X = x + xx;
      if (X < 0 || X >= g.W) continue;
      let c = pal[v];
      if (rk && side) { const nx = xx + side, nv = nx < 0 || nx >= n ? 0 : row[flip ? n - 1 - nx : nx]; if (!nv) c = c.map((q, j) => q + L.key[j] * 90 * rk); } // 日の向きのとなりが空いている＝ふち
      if (Y > waterY) c = mix(c, wcol, Math.min(0.85, 0.45 + (Y - waterY) * 0.08));
      const o = (Y * g.W + X) * 4; d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2];
    }
  }
}

export function drawThings(b, g, model, v, L, sun, t, info) {
  const list = [], haze = model.sky.haze;
  const hz = (z) => Math.min(0.8, haze * (1 - z) ** 1.7 * 0.55 * (0.55 + 0.45 * L.day));
  // 植物（風で2こま）
  for (const p of floraSlots(g, model)) {
    const f = Math.floor(t * 1.2 + p.ph) % 2, img = memo(`pli:${p.dna.seed}:${f}`, () => drawPlant(p.dna, f));
    list.push({ y: p.y, kind: 'plant', img, x: p.x, top: p.y - 15, z: p.z, glow: p.dna.glow });
  }
  // 建物（遠い所に。浮く町は空へ）。夜は窓あかり
  for (const s of buildingSlots(g, model, v.civs)) {
    const lift = s.float ? 30 + Math.round(Math.sin(t * 0.7 + s.i) * 2) : 0;
    list.push({ y: s.y, kind: 'bd', img: s.bd.img, x: s.x, top: s.y - 63 - lift, z: s.z, ruin: s.ruin, lift });
  }
  // 生き物：多い系統から少しだけ（全部はシミュレートしない）
  const shown = [];
  v.lineages.slice(0, 3).forEach((l, k) => { const n = Math.max(1, Math.min(3, Math.round(Math.log10(l.pop + 1)))); for (let j = 0; j < n && shown.length < 7; j++) shown.push([l, k * 3 + j]); });
  for (const [l, j] of shown) {
    const fly = l.traits.buoyancy > 0.5 || l.dna.bodyPlan === 'floater', swim = !fly && l.traits.aquatic > 0.55 && g.water.length > 40;
    const z = 0.42 + ((j * 0.371) % 1) * 0.5, y0 = fly ? Math.round(g.HZ * (0.3 + ((j * 0.29) % 0.45))) : rowOf(g, z);
    const sp = fly ? [0, g.W - 1] : span(g, y0, swim ? [K.WATER] : [K.GROUND, K.ICE]) || span(g, y0, [K.GROUND, K.ICE, K.WATER]);
    if (!sp) continue;
    const lo = sp[0], hi = Math.max(lo + 1, sp[1] - 31), wspan = hi - lo, speed = 3 + ((j * 7) % 5) * 1.4;
    const pos = (((j * 0.618034) % 1) * wspan * 2 + t * speed) % (wspan * 2), dir = pos < wspan;
    const x = Math.round(lo + (dir ? pos : wspan * 2 - pos)), f = Math.floor(t * 5 + j) % FRAMES;
    const img = memo(`cr:${l.dna.seed}:${f}`, () => drawCreature(l.dna, f));
    const bob = fly ? Math.round(Math.sin(t * 1.3 + j) * 3) : 0;
    list.push({ y: fly ? y0 + 60 : y0, kind: 'cr', img, x, top: y0 - 31 + bob + (swim ? 12 : 0), z: fly ? 0.3 : z, flip: !dir, fly, swim, wy: swim ? y0 - 2 : Infinity });
  }
  // 奥から順に
  list.sort((a, c) => a.y - c.y);
  const wcol = model.water.col.map((c, j) => c * (L.amb[j] + L.key[j] * 0.6));
  for (const s of list) {
    const glowRoles = s.kind === 'bd' ? (L.night + L.twi * 0.5 > 0.35 && !s.ruin ? [B_ROLE.WIN, ROLE.GLOW] : [ROLE.GLOW]) : s.glow || s.kind === 'cr' ? [ROLE.GLOW, ROLE.EYE] : [];
    const pal = litPalette(s.img.palette, L, hz(s.z), glowRoles, s.ruin);
    if (!s.fly && !s.swim) castShadow(b, g, s.img, s.x, s.top + (s.lift || 0), L, s.flip, s.lift ? 0 : 1);
    blit(b, g, s.img, pal, s.x, s.top, s.flip, L, !s.ruin, s.wy, wcol);
    // 光る所を光の層へ
    if (glowRoles.length && info.lights.length < 90) collectGlow(s, glowRoles, L, info);
  }
}
function collectGlow(s, roles, L, info) {
  const px = s.img.pixels, n = px.length, pal = s.img.palette, step = s.kind === 'bd' ? 3 : 2;
  for (let y = 0; y < n; y += step) for (let x = 0; x < n; x += step) {
    const v = px[y][s.flip ? n - 1 - x : x];
    if (!roles.includes(v) || v === ROLE.EYE) continue;
    const c = pal[v], a = s.kind === 'bd' ? 0.28 * (L.night + L.twi * 0.5) : 0.2 + 0.25 * L.night;
    if (info.lights.length < 90) info.lights.push([s.x + x, s.top + y, `${c[0]},${c[1]},${c[2]}`, s.kind === 'bd' ? 4 : 3, a]);
  }
}
