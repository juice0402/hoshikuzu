// めったに出ない地形の大きな物（48×48・コードのドット絵）：巨大キノコ（巨大キノコの谷）・結晶の木（結晶の森）
// 光は左上。光る所（GLOW）は things.js で暗くしない。色は星ごとの色の組み合わせ（model.giant）
import { makeRng } from '../core/rng.js';
import { ROLE } from './palette.js';
import { makeGrid, put, ellipse, line, poly, finish, get, hsl } from './raster.js';

export const G_SIZE = 48;
const STEM = 8, STEM_D = 9, GILL = 10;
const M = ROLE.MAIN, A = ROLE.ACCENT, GL = ROLE.GLOW;
const mixC = (a, b, t) => a.map((v, j) => Math.round(v + (b[j] - v) * t));

function mushroom(g, r) {
  const B = G_SIZE - 1, cw = r.int(14, 21), ch = r.int(8, 12), stemH = r.int(18, 27), sw = r.int(3, 4), lean = r.int(-3, 3), capY = B - stemH, cx = 24 + lean;
  for (let y = capY; y <= B; y++) { // 柄：根もとが少し広がる・右がわは影
    const t = (y - capY) / stemH, x0 = Math.round(24 + lean * (1 - t)), w = sw + (t > 0.82 ? Math.round((t - 0.82) * 14) : 0);
    for (let x = x0 - w; x <= x0 + w; x++) put(g, x, y, x > x0 + w * 0.3 ? STEM_D : STEM);
  }
  ellipse(g, cx, capY + 1, cw, ch, M, (x, y) => y <= capY + 1); // かさ（半分のだ円）
  ellipse(g, cx, capY + 1, cw - 1, 2.6, GILL, (x, y) => y > capY); // かさの裏（ひだ）
  for (let k = r.int(5, 8); k > 0; k--) { // 水玉の模様
    const a = r.range(-0.85, 0.85), rr = r.range(0.25, 0.8), x = Math.round(cx + Math.sin(a) * cw * rr), y = Math.round(capY - Math.cos(a) * ch * rr * 0.9), s = r.int(1, 2);
    for (let dy = -s; dy <= s; dy++) for (let dx = -s; dx <= s; dx++) if (Math.abs(dx) + Math.abs(dy) <= s && get(g, x + dx, y + dy) === M) put(g, x + dx, y + dy, A);
  }
  for (let x = cx - cw + 3; x <= cx + cw - 3; x += r.int(3, 5)) if (get(g, x, capY + 2) === GILL) put(g, x, capY + 2, GL); // ひだの下で光る粒
}

function crystalTree(g, r) {
  const B = G_SIZE - 1, n = r.int(3, 5), prisms = [];
  for (let k = 0; k < n; k++) {
    const main = k === 0, bx = 24 + (main ? r.int(-2, 2) : r.int(-11, 11)), h = main ? r.int(36, 44) : r.int(16, 32), w = main ? r.int(3, 4) : r.int(2, 3), tilt = main ? r.int(-3, 3) : Math.sign(bx - 24 || 1) * r.int(3, 9);
    prisms.push({ bx, h, w, tilt, main });
  }
  prisms.sort((a, b) => a.h - b.h); // 低い物から（高い物が手前に重なる）
  const x0 = Math.min(...prisms.map((p) => p.bx - p.w)), x1 = Math.max(...prisms.map((p) => p.bx + p.w));
  ellipse(g, (x0 + x1) / 2, B, (x1 - x0) / 2 + 2, 3, M); // 根もとの結晶の山（ぜんぶを1つにつなぐ）
  for (const p of prisms) {
    const tx = p.bx + p.tilt, ty = B - p.h, sh = Math.round(p.w * 1.6);
    poly(g, [[p.bx - p.w, B], [p.bx + p.w, B], [tx + p.w, ty + sh], [tx, ty], [tx - p.w, ty + sh]], M);
    line(g, p.bx + 1, B, tx + 1, ty + sh, ROLE.SHADOW); // 右の面は影
    line(g, p.bx + 2, B, tx + 2, ty + sh, ROLE.SHADOW, 1, M);
    line(g, p.bx - p.w + 1, B - 1, tx - p.w + 1, ty + sh, ROLE.LIGHT, 1, M); // 左のふちは明るく
    if (p.main || r.chance(0.5)) line(g, p.bx, B - 2, tx, ty + sh + 1, GL, 1, M); // 芯が光る
    put(g, tx, ty + 1, GL);
  }
  for (let k = r.int(3, 6); k > 0; k--) { const x = r.int(x0, x1); let y = B; while (y > 0 && get(g, x, y)) y--; if (y < B - 1 && y > B - 6) { put(g, x, y, M); put(g, x, y - 1, GL); } } // 山の上の小さな結晶
}

// kind：'mushroom' | 'crystal'。cols：model.giant（glowH 光る色相・glow 光る色・cap かさの色相・pale 柄の色）
export function drawGiant(kind, seed, cols) {
  const r = makeRng('giant', kind, seed), g = makeGrid(G_SIZE);
  if (kind === 'mushroom') mushroom(g, r); else crystalTree(g, r);
  const pixels = finish(g, 2), pal = [];
  if (kind === 'mushroom') {
    const h = cols.cap + r.int(-20, 20);
    pal[ROLE.OUTLINE] = hsl(h, 50, 12); pal[ROLE.SHADOW] = hsl(h + 8, 58, 34); pal[M] = hsl(h, 60, 48); pal[ROLE.LIGHT] = hsl(h - 8, 52, 64);
    pal[A] = mixC(cols.pale, [255, 255, 255], 0.3); pal[GL] = cols.glow; pal[STEM] = cols.pale; pal[STEM_D] = mixC(cols.pale, [40, 36, 52], 0.35); pal[GILL] = hsl(h, 30, 24);
  } else {
    const h = cols.glowH + r.int(-14, 14);
    pal[ROLE.OUTLINE] = hsl(h, 50, 14); pal[ROLE.SHADOW] = hsl(h + 12, 55, 36); pal[M] = hsl(h, 60, 54); pal[ROLE.LIGHT] = hsl(h - 6, 70, 76);
    pal[A] = hsl(h, 70, 76); pal[GL] = mixC(cols.glow, [255, 255, 255], 0.25);
  }
  pal[ROLE.NONE] = null; pal[ROLE.EYE] = [245, 245, 235];
  return { pixels, palette: pal };
}
