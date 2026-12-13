// ルール版17（12/13 しょーくん「町が星を変える→次の命・命が景色を変える」）：町と命が変えた土地を窓に（見た目だけ）
//   しくみの土地（地域ごとの field 畑・pond ため池・road 石の道・cut 木を切ったあと・meadow 草原）は、陸と岸のいちばん大きい値で見せる
//   （窓の町は どの地域の町でも大きい順に出る＝土地も星のどこかの町の手入れ）。値は10段にまるめて、変わった時だけ場所を作りなおす
//   畑：育てる・食の町が生きている間は作物のすじ／町がなくなると花のまじる草（bloom）・ため池・石の道（古いほど とぎれる）・切り株（町が切るのをやめると芽が出る）
//   草原と木を切ったあとは、窓の若木と しげみが へる（things.js の floraSlots）・夜の海は 光る器官のある命が多いほど 波が光る（seaGlow）
import { makeRng, hashString } from '../../core/rng.js';
import { drawMark, MK_SIZE, cropHue, cropColor } from '../../art/marks.js';
import { hsl, mix } from '../pixels.js';
import { K } from './terrain.js';

export { MK_SIZE, drawMark };
const KEYS = ['field', 'pond', 'road', 'cut', 'meadow'];
const SEA = new Set(['r3', 'r7']);
const q10 = (x) => Math.round(Math.min(1, Math.max(0, x)) * 10) / 10;

// いまの土地（陸と岸のいちばん大きい値）・畑をたがやす町がいるか・木を切っている町がいるか・夜の海の光（光る器官のある命の海の数）
export function landNow(v) {
  const out = { field: 0, pond: 0, road: 0, cut: 0, meadow: 0, farm: false, cutting: false, glowSea: 0, rainK: 1 };
  for (const g of v.planet?.regions || []) { if (g.ocean) continue; for (const k of KEYS) out[k] = Math.max(out[k], g[k] || 0); }
  for (const c of v.civs || []) {
    if (c.state !== 'alive') continue;
    const fns = (c.techs || []).map((x) => x.fn);
    if (fns.includes('grow') || fns.includes('food')) out.farm = true;
    if (c.material === 'wood' || c.energy === 'fire' || (c.energies || []).includes('fire')) out.cutting = true;
  }
  let lamp = 0;
  for (const l of v.lineages || []) {
    const parts = l.dna?.parts || [], p = parts.find((x) => x.t === 'lamp');
    if (!p) continue;
    let n = 0; for (const id of SEA) n += l.pops?.[id] || 0;
    lamp += n * (p.s ?? 0.5) * (p.n ?? 1);
  }
  out.glowSea = Math.min(1, Math.log10(1 + lamp) / 2.6);
  let pl = 0, n = 0; for (const g of v.planet?.regions || []) if (!g.ocean && (g.area ?? 1) > 0) { pl += g.plant || 0; n++; }
  out.rainK = Math.round(Math.max(0.5, 1 + 0.8 * (n ? pl / n : 0) - 0.6 * out.cut) * 10) / 10; // 森が雨をよぶ（しくみの forestWet と同じ向き）・木を切ると雨がへる
  return out;
}
export const landSig = (ld) => `${KEYS.map((k) => q10(ld[k])).join(',')}|${ld.farm ? 1 : 0}${ld.cutting ? 1 : 0}`;

// 若木・しげみを へらす割合（草原と、木を切ったあと）
export const thinOf = (ld) => Math.min(0.75, (ld?.meadow || 0) * 0.45 + (ld?.cut || 0) * 0.8);
export const thinned = (seed, x, y, ld) => (hashString(`${seed}:${x}:${y}`) % 1000) / 1000 < thinOf(ld);

// 置く場所（h：things.js の memo・rowOf・scaleAt）
export function markSlots(g, model, ld, h) {
  return h.memo(`mk:${g.key}:${landSig(ld)}`, () => {
    if (model.under) return [];
    const seed = model.fixed.terrainSeed, out = [], boxes = [];
    const cr = makeRng('mark-crop', seed), crop = cropColor(cropHue(cr)), G = model.ground;
    const colors = { soil: G.soil, grass: G.grass, stone: model.terrain.stone, water: model.water.col, crop, flower: hsl(cr.pick([330, 48, 280, 12]), 70, 70), wood: hsl(28, 36, 36), moss: mix(G.grass, model.terrain.stone, 0.45) };
    const free = (x, y, w, hgt) => !boxes.some((b) => x < b[0] + b[2] && x + w > b[0] && y - hgt < b[1] && y > b[1] - b[3]);
    const ground = (x, y) => x >= 0 && x < g.W && y >= 0 && y < g.H && g.mask[y * g.W + x] === K.GROUND;
    const place = (kind, n, k, zLo, zHi, flat) => {
      const r = makeRng('mark', seed, kind);
      for (let tries = 0, got = 0; tries < n * 20 && got < n; tries++) {
        const z = zLo + (zHi - zLo) * r.next(), y = h.rowOf(g, z), m = Math.max(6, Math.round(MK_SIZE * h.scaleAt(z) * k)), x = r.int(m >> 1, g.W - 1 - (m >> 1));
        const w = flat ? m : Math.max(3, m >> 2), hh = flat ? Math.max(2, Math.round(m * 0.35)) : Math.max(3, m >> 2);
        if (!ground(x, y) || !ground(x - (w >> 1), y) || !ground(x + (w >> 1), y) || !free(x - (w >> 1), y, w, hh)) continue;
        boxes.push([x - (w >> 1), y, w, hh]);
        out.push({ kind, seed: `${seed}:${kind}:${got}`, x, y, z, k, flat, colors }); got++;
      }
    };
    if (ld.field >= 0.15) place(ld.farm ? 'field' : 'bloom', 1 + Math.min(3, Math.floor(ld.field * 4)), 2.6, 0.4, 0.85, true);
    if (ld.pond >= 0.2) place('pond', ld.pond >= 0.55 ? 2 : 1, 2.2, 0.4, 0.8, true);
    if (ld.cut >= 0.15) place(ld.cutting ? 'stump' : 'sprout', Math.min(9, Math.round(ld.cut * 10)), 1, 0.3, 0.9, false);
    if (ld.road >= 0.2) { // 石の道：手前を横切る1本（古い道ほど とぎれとぎれ）
      const r = makeRng('mark-road', seed), z0 = 0.5 + r.next() * 0.25, ph = r.next() * 6.28, keep = Math.min(1, 0.35 + ld.road * 0.9);
      for (let x = 0, i = 0; x < g.W; i++) {
        const z = z0 + 0.05 * Math.sin((x / g.W) * 7 + ph), y = h.rowOf(g, z), m = Math.max(6, Math.round(MK_SIZE * h.scaleAt(z) * 1.2));
        if (ground(x + (m >> 1), y) && r.next() < keep && free(x, y, m, 2)) out.push({ kind: 'stones', seed: `${seed}:road:${i}`, x: x + (m >> 1), y, z, k: 1.2, flat: true, colors });
        x += m;
      }
    }
    return out;
  });
}

// 夜の海の光：光る器官のある命が多い海は、夜に波がちらちら光る（窓の水の画素〈vm＝窓の画素ごとの種類〉の一部を、時間で入れかわりながら明るく）
export function seaGlow(b, vm, L, t, glow, col) {
  const night = Math.max(0, (L.night ?? 0) - 0.25) / 0.75;
  if (!(glow > 0.05) || night <= 0) return;
  const d = b.d, n = b.W * b.H, tick = Math.floor(t * 2.5), dens = glow * night * 0.09, k = 0.35 + 0.45 * night;
  for (let i = (tick & 1); i < n; i += 2) {
    if (vm[i] !== K.WATER) continue;
    const hsh = Math.imul(i ^ (tick * 40503), 2654435761) >>> 0;
    if ((hsh % 10000) / 10000 >= dens) continue;
    const o = i * 4;
    d[o] = Math.round(d[o] + (col[0] - d[o]) * k); d[o + 1] = Math.round(d[o + 1] + (col[1] - d[o + 1]) * k); d[o + 2] = Math.round(d[o + 2] + (col[2] - d[o + 2]) * k);
  }
}
