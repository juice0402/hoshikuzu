// 宇宙から見た惑星（コードのドット絵）：陸と海・氷・雲・植物の色・空気のふち・夜の町あかり。光は左上
import { makeRng } from '../core/rng.js';
import { px, hsl, mix } from './pixels.js';

const LAND = { rock: 22, ice: 205, mystic: 285 };
const SEA = { rock: 212, ice: 200, mystic: 172 };

// 経度・緯度のなめらかな乱数（seed で決まる）
export function makeNoise(seed) {
  const r = makeRng('planet-noise', seed);
  const GX = 24, GY = 12, g = Array.from({ length: GX * GY }, () => r.next());
  const at = (i, j) => g[(((j % GY) + GY) % GY) * GX + (((i % GX) + GX) % GX)];
  return (u, v) => { // u: 0..1 経度（くり返す）、v: 0..1 緯度
    const x = u * GX, y = v * (GY - 1), i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = at(i, j) + (at(i + 1, j) - at(i, j)) * sx, b = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * sx;
    return a + (b - a) * sy;
  };
}

export function drawPlanet(buf, pv, noise, cx, cy, R, rot, civLights = 0) {
  const landH = LAND[pv.choice] ?? 22, seaH = SEA[pv.choice] ?? 212;
  const green = Math.min(1, pv.plant * 1.4);
  const landCol = (lat) => hsl(landH + (pv.choice === 'mystic' ? -110 : 85) * green, 35 + 15 * green, 42 - 6 * green + lat * 4);
  const seaCol = hsl(seaH, 55, 36);
  const ice = [232, 238, 248];
  const L = [-0.62, -0.58, 0.53];
  const iceLat = 1 - Math.min(0.95, pv.iceCover * 1.1 + Math.max(0, -pv.temperature) / 120);
  const cloudAmt = Math.min(0.5, pv.humidity * 0.6);
  for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
    const d2 = x * x + y * y;
    if (d2 > R * R) continue;
    const nx = x / R, ny = y / R, nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
    const lon = Math.atan2(nx, nz) / (Math.PI * 2) + rot, lat = Math.asin(ny) / Math.PI + 0.5;
    const h = noise(lon, lat);
    let col = h < pv.liquidCover * 0.95 + 0.05 * (pv.liquidCover > 0.02 ? 1 : 0) ? seaCol : landCol(Math.abs(lat - 0.5));
    if (Math.abs(lat - 0.5) * 2 > iceLat) col = ice;
    const cloud = noise(lon * 1.7 + 0.3 + rot * 0.6, lat * 0.9 + 0.05);
    if (cloud > 1 - cloudAmt) col = mix(col, [240, 244, 255], 0.75);
    const lit = nx * L[0] + ny * L[1] + nz * L[2];
    const band = lit > 0.55 ? 1.12 : lit > 0.15 ? 1 : lit > -0.25 ? 0.72 : 0.42; // 段で影をつける（ドット絵らしく）
    col = col.map((v) => Math.min(255, Math.round(v * band)));
    if (lit < -0.25 && civLights > 0 && noise(lon * 3, lat * 2) > 1 - civLights * 0.15 && h > pv.liquidCover) col = [255, 214, 120];
    if (d2 > (R - 1) * (R - 1)) col = mix(col, rim(pv), 0.6);
    px(buf, cx + x, cy + y, col);
  }
}
function rim(pv) {
  if (pv.pressure < 0.1) return [60, 60, 70];
  return pv.o2ratio > 0.15 ? [140, 190, 255] : pv.co2 > 0.5 ? [240, 170, 110] : [190, 170, 230];
}
