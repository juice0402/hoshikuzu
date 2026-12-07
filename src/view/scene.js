// 観測船の窓から見た地表（04 の 7 のレイヤー順）：空・天体 → 遠景 → 地表と水 → 植物 → 建物・生き物 → 光 → 窓枠
// シミュレーションの状態（view）を読むだけ。乱数は 'scene' の系列で、同じ状態なら同じ景色
import { makeRng } from '../core/rng.js';
import { drawCreature, FRAMES } from '../art/creature.js';
import { randomPlant, drawPlant } from '../art/plant.js';
import { makeCulture, randomBuilding, drawBuilding, MATERIALS } from '../art/building.js';
import { rectFill, px, blit, mix, hsl } from './pixels.js';

export const WIN = { x0: 12, y0: 44, x1: 168, y1: 268 }; // 窓の内側（180×320 の画面の中）
const HORIZON = 196, BACK = 230, FRONT = 262;
const cache = new Map();
const memo = (k, f) => { if (!cache.has(k)) { if (cache.size > 600) cache.clear(); cache.set(k, f()); } return cache.get(k); };

function skyColors(p) {
  if (p.pressure < 0.08) return [[6, 8, 20], [14, 16, 34]];
  if (p.o2ratio > 0.15) return [hsl(212, 55, 58 - Math.min(20, p.pollution * 30)), hsl(200, 50, 78)];
  if (p.co2 > 0.45) return [hsl(24, 55, 50), hsl(38, 70, 72)];
  return [hsl(265, 30, 40), hsl(300, 35, 66)];
}
const GROUND = { rock: 24, ice: 205, mystic: 280 };

export function drawWindow(b, v, t, worldSeed) {
  const p = v.planet;
  const { x0, y0, x1, y1 } = WIN, clip = [x0, y0, x1, y1];
  // 空（段のグラデーション）と太陽・雲・星
  const [top, low] = skyColors(p);
  for (let y = y0; y < HORIZON; y++) {
    const k = Math.floor(((y - y0) / (HORIZON - y0)) * 6) / 6;
    rectFill(b, x0, y, x1 - x0, 1, mix(top, low, k));
  }
  const r = makeRng('scene', worldSeed);
  if (p.pressure < 0.3) for (let i = 0; i < 40; i++) px(b, r.int(x0, x1), r.int(y0, HORIZON - 30), [200, 210, 255]);
  const sunR = Math.round(5 + p.light * 3);
  for (let y = -sunR; y <= sunR; y++) for (let x = -sunR; x <= sunR; x++) if (x * x + y * y <= sunR * sunR) px(b, 40 + x, 78 + y, x * x + y * y > (sunR - 2) ** 2 ? [255, 226, 160] : [255, 248, 222]);
  const clouds = Math.round(p.humidity * 7);
  for (let i = 0; i < clouds; i++) {
    const cx = ((r.int(0, 300) + t * (2 + i % 3)) % 220) - 20 + x0, cy = r.int(y0 + 8, HORIZON - 50), w = r.int(14, 30);
    for (let k = 0; k < w; k++) { const h = Math.round(3 * Math.sin((k / w) * Math.PI)) + 1; for (let j = 0; j < h; j++) if (cx + k >= x0 && cx + k < x1) px(b, cx + k, cy - j, mix(low, [255, 255, 255], 0.7)); }
  }
  // 遠景の山
  const gH = GROUND[p.choice] ?? 24, green = Math.min(1, p.plant * 1.5);
  const far = mix(hsl(gH, 25, 44), low, 0.45);
  for (let x = x0; x < x1; x++) {
    const h = Math.round(10 + 7 * Math.sin(x * 0.07 + r.next()) + 5 * Math.sin(x * 0.19));
    rectFill(b, x, HORIZON - h, 1, h, far);
  }
  // 地表（氷・植物の色）と水
  const ground = p.iceCover > 0.4 ? [222, 230, 244] : hsl(gH + (p.choice === 'mystic' ? -110 : 85) * green, 32 + 14 * green, 34);
  for (let y = HORIZON; y < y1; y++) rectFill(b, x0, y, x1 - x0, 1, mix(ground, [10, 12, 22], ((y - HORIZON) / (y1 - HORIZON)) * 0.35));
  const waterW = Math.round((x1 - x0) * Math.min(0.6, p.liquidCover * 0.6));
  if (waterW > 2) {
    const wc = p.iceCover > 0.5 ? [200, 220, 240] : hsl(p.choice === 'mystic' ? 172 : 208, 55, 40);
    for (let y = HORIZON + 4; y < y1; y++) rectFill(b, x1 - waterW - Math.round((y - HORIZON) * 0.25), y, waterW + Math.round((y - HORIZON) * 0.25), 1, wc);
    for (let i = 0; i < 6; i++) px(b, x1 - waterW + ((i * 23 + t * 4) % waterW), HORIZON + 8 + i * 9, mix(wc, [255, 255, 255], 0.5));
  }
  const landR = x1 - waterW - 8;

  // 建物（文明ごとに同じ素材と色）。遺跡はくすませる
  const civs = v.civs.slice(-2);
  let bx = x0 + 2;
  for (const c of civs) {
    const material = MATERIALS.includes(c.material) ? c.material : MATERIALS[0];
    const cul = memo(`cul:${c.cultureSeed}:${material}:${c.floatTech}:${c.hands}`, () => makeCulture(c.cultureSeed, { material, floatTech: c.floatTech, hands: c.hands }));
    const n = c.state === 'ruin' ? 2 : Math.min(3, c.buildings);
    for (let i = 0; i < n && bx < landR - 20; i++) {
      const bd = memo(`bd:${c.cultureSeed}:${i}:${material}:${c.floatTech}`, () => { const d = randomBuilding(cul, `w${i}`); return { d, img: drawBuilding(d, cul) }; });
      const lift = bd.d.foundation === 'floating' ? 26 + Math.round(Math.sin(t * 0.8 + i) * 2) : 0;
      blit(b, bd.img.pixels, bd.img.palette, bx, BACK - 64 - lift, false, c.state === 'ruin' ? [[90, 92, 100], 0.55 + c.ruin * 0.3] : null, clip);
      bx += 46;
    }
  }
  // 植物（植物の量で数が変わる・惑星の色に寄せる）
  const plants = Math.round(p.plant * 22);
  for (let i = 0; i < plants; i++) {
    const pd = memo(`pl:${worldSeed}:${i}:${gH}`, () => randomPlant(`${worldSeed}-w${i}`, { hue: gH + 85 }));
    const x = x0 + 2 + Math.round(((i * 0.618034) % 1) * Math.max(8, landR - x0 - 10)), y = BACK + ((i * 13) % 30) - 16; // 黄金比でちらす
    const img = memo(`pli:${pd.seed}:${Math.floor(t * 1.5) % 2}`, () => drawPlant(pd, Math.floor(t * 1.5) % 2));
    blit(b, img.pixels, img.palette, x, y, false, null, clip);
  }
  // 生き物（多い系統から代表を少しだけ・全部はシミュレートしない）
  const shown = [];
  v.lineages.slice(0, 3).forEach((l, k) => { const n = Math.max(1, Math.min(3, Math.round(Math.log10(l.pop + 1)))); for (let j = 0; j < n && shown.length < 6; j++) shown.push([l, k * 3 + j]); });
  for (const [l, j] of shown) {
    const swim = l.traits.aquatic > 0.55 && waterW > 20, fly = l.traits.buoyancy > 0.5 || l.dna.bodyPlan === 'floater';
    const lo = swim ? x1 - waterW : x0, hi = swim ? x1 - 32 : landR - 24;
    const span = Math.max(1, hi - lo), speed = 4 + ((j * 7) % 5) * 1.7;
    const pos = (((j * 0.618034) % 1) * span * 2 + t * speed) % (span * 2), dir = pos < span;
    const x = Math.round(lo + (dir ? pos : span * 2 - pos));
    const y = fly ? 70 + ((j * 29) % 90) + Math.round(Math.sin(t * 1.3 + j) * 3) : swim ? FRONT - 26 - (j % 2) * 10 : FRONT - 30 - (j % 3) * 5;
    const f = Math.floor(t * 5 + j) % FRAMES;
    const img = memo(`cr:${l.dna.seed}:${f}`, () => drawCreature(l.dna, f));
    blit(b, img.pixels, img.palette, x, y, !dir, swim ? [[40, 80, 140], 0.25] : null, clip);
  }
  // 汚れ・夜ではなく昼の固定（季節・天気のレイヤーはあとで）
  if (p.pollution > 0.3) for (let y = y0; y < y1; y += 2) for (let x = x0 + (y % 4); x < x1; x += 4) px(b, x, y, mix(top, [120, 110, 90], 0.5));
}

// 観測船の窓枠と、窓のまわりの壁（どの惑星でも同じ。04 の 7）
// 船の壁の色（ゲームの画面の外＝縦長のスマホのふちでも、同じ模様が続くように座標から決める）
const WALL = [24, 28, 44], WALL2 = [30, 35, 54];
export const shipWall = (x, y) => ((Math.floor(y / 24) + Math.floor(x / 45)) % 2 ? WALL : WALL2);

export function drawShip(b) {
  const { x0, y0, x1, y1 } = WIN;
  const metal = [86, 94, 122], metalL = [138, 148, 182], metalD = [46, 52, 74];
  for (let y = 0; y < b.H; y++) for (let x = 0; x < b.W; x++) {
    if (x >= x0 && x < x1 && y >= y0 && y < y1) continue;
    px(b, x, y, shipWall(x, y));
  }
  for (let i = 1; i <= 4; i++) {
    const c = i === 1 ? metalD : i === 2 ? metal : i === 3 ? metal : metalL;
    rectFill(b, x0 - i, y0 - i, x1 - x0 + i * 2, 1, i === 4 ? metalL : c);
    rectFill(b, x0 - i, y1 + i - 1, x1 - x0 + i * 2, 1, i === 4 ? metalD : c);
    rectFill(b, x0 - i, y0 - i, 1, y1 - y0 + i * 2, i === 4 ? metalL : c);
    rectFill(b, x1 + i - 1, y0 - i, 1, y1 - y0 + i * 2, i === 4 ? metalD : c);
  }
  for (const [x, y] of [[x0 - 3, y0 - 3], [x1 + 2, y0 - 3], [x0 - 3, y1 + 2], [x1 + 2, y1 + 2], [(x0 + x1) >> 1, y0 - 3], [(x0 + x1) >> 1, y1 + 2]]) { px(b, x, y, metalL); px(b, x + 1, y + 1, metalD); }
}
