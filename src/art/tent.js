// 新しい町のはじめの1軒：テント 64×64（12/9・文明の色・光は左上）。町が育つと建物の表の家に建てかわる（足場つき・land/events.js）
import { buildingPalette } from './building.js';
import { B_ROLE } from './building-materials.js';
import { ROLE } from './palette.js';
import { makeRng } from '../core/rng.js';

export function drawTent(cu, seed) {
  const N = 64, px = Array.from({ length: N }, () => new Array(N).fill(0)), r = makeRng('tent', seed);
  const w = r.int(9, 12), h = r.int(13, 17), cx = 32, base = N - 3, apex = base - h;
  const set = (x, y, v) => { if (x >= 0 && y >= 0 && x < N && y < N) px[y][x] = v; };
  for (let y = apex; y <= base; y++) {
    const half = Math.round(((y - apex) / h) * w);
    for (let x = cx - half; x <= cx + half; x++) set(x, y, x < cx - half * 0.35 ? ROLE.LIGHT : x > cx + half * 0.4 ? ROLE.SHADOW : ROLE.MAIN);
    set(cx - half - 1, y, ROLE.OUTLINE); set(cx + half + 1, y, ROLE.OUTLINE);
  }
  set(cx, apex - 1, ROLE.OUTLINE);
  for (let k = 1; k <= 3; k++) set(cx, apex - 1 - k, B_ROLE.TRIM); // 柱のさき
  set(cx + 1, apex - 4, ROLE.ACCENT); set(cx + 2, apex - 4, ROLE.ACCENT); // 小さな旗
  const dh = Math.round(h * 0.55); // 入り口
  for (let y = base - dh; y <= base; y++) { const half = Math.round(((y - (base - dh)) / dh) * Math.max(2, w * 0.35)); for (let x = cx - half; x <= cx + half; x++) set(x, y, B_ROLE.DARK); }
  for (let x = cx - w - 3; x <= cx + w + 3; x++) set(x, base + 1, B_ROLE.EARTH); // 足もとの土
  for (let k = 0; k < 2; k++) { const sx = k ? cx + w + 3 : cx - w - 3; set(sx, base, B_ROLE.TRIM); set(sx, base - 1, B_ROLE.TRIM); } // くい
  return { pixels: px, palette: buildingPalette(cu) };
}
