// 命の跡（32×32・コードのドット絵）：すみか（塚・巣・サンゴ）と骨。町のない星でも、命がいた・いるしるしが景色に残る
// 色は系統の DNA から（hue・accentHue）。光は左上
import { makeRng } from '../core/rng.js';
import { ROLE } from './palette.js';
import { makeGrid, put, ellipse, line, finish, get, hsl } from './raster.js';

export const T_SIZE = 32;
const M = ROLE.MAIN, A = ROLE.ACCENT, S = ROLE.SHADOW, HOLE = 8;

function mound(g, r) { // 土の塚：上に開いた穴がいくつか
  const B = T_SIZE - 1, w = r.int(9, 14), h = r.int(10, 18), cx = 16 + r.int(-2, 2);
  ellipse(g, cx, B, w, h, M, (x, y) => y <= B);
  for (let k = r.int(1, 2); k > 0; k--) ellipse(g, cx + r.int(-w + 4, w - 4), B - r.int(3, 6), r.int(2, 4), r.int(3, 6), M, (x, y) => y <= B); // こぶ
  for (let k = r.int(2, 4); k > 0; k--) { const x = cx + r.int(-w + 4, w - 4); let y = B; while (y > 0 && get(g, x, y - 1)) y--; const yy = y + r.int(3, Math.max(3, h - 4)); put(g, x, yy, HOLE); put(g, x + 1, yy, HOLE); put(g, x, yy + 1, HOLE); put(g, x + 1, yy + 1, HOLE); }
  for (let k = 0; k < 14; k++) { const x = r.int(cx - w, cx + w), y = r.int(B - h, B); if (get(g, x, y) === M) put(g, x, y, A); } // 小石
}
function nest(g, r) { // 小枝の巣：おわんの形に枝を編む。中に卵
  const B = T_SIZE - 1, w = r.int(8, 12), cx = 16;
  for (let k = 0; k < 26; k++) { const a = r.range(0.15, Math.PI - 0.15), x0 = cx + Math.cos(a) * w, y0 = B - 2 - Math.sin(a) * 5; line(g, Math.round(x0 - 3), Math.round(y0 + r.int(-1, 1)), Math.round(x0 + 3), Math.round(y0 + r.int(-1, 1)), k % 3 ? M : S); }
  ellipse(g, cx, B - 5, w - 2, 3, M, (x, y) => y >= B - 5);
  for (let k = r.int(2, 3), i = 0; i < k; i++) ellipse(g, cx - 3 + i * 3, B - 7, 1.4, 2, A);
}
function reef(g, r) { // サンゴ：根もとから枝分かれして上へ
  const B = T_SIZE - 1;
  const grow = (x, y, len, ang, w, depth) => {
    const x2 = x + Math.cos(ang) * len, y2 = y - Math.sin(ang) * len;
    line(g, Math.round(x), Math.round(y), Math.round(x2), Math.round(y2), depth > 1 ? M : A, w);
    if (depth > 0) for (let k = r.int(1, 2); k >= 0; k--) grow(x2, y2, len * r.range(0.55, 0.8), ang + r.range(-0.7, 0.7), Math.max(1, w - 1), depth - 1);
  };
  for (let k = r.int(2, 3); k > 0; k--) grow(16 + r.int(-7, 7), B, r.range(6, 10), Math.PI / 2 + r.range(-0.5, 0.5), 2, 3);
  ellipse(g, 16, B, 11, 2, M, (x, y) => y <= B);
}
function bones(g, r, size) { // 骨：あばら・背骨・頭。体の大きさで長さが変わる
  const B = T_SIZE - 1, len = Math.round(8 + size * 14), x0 = 16 - (len >> 1);
  line(g, x0, B - 2, x0 + len, B - 3, M, 1); // 背骨
  for (let x = x0 + 3; x < x0 + len - 3; x += 2) line(g, x, B - 3, x + 1, B - 3 - r.int(3, 5) - Math.round(size * 3), M); // あばら
  ellipse(g, x0 + len + 2, B - 4, 2.5, 2, M); put(g, x0 + len + 2, B - 4, S); // 頭（目のくぼみ）
  line(g, x0 - 2, B, x0, B - 2, M);
}

// kind：'mound' 塚 | 'nest' 巣 | 'reef' サンゴ | 'bones' 骨。dna は系統の見た目の DNA
export function drawTrace(kind, seed, dna = {}, size = 0.5) {
  const r = makeRng('trace', kind, seed), g = makeGrid(T_SIZE), h = dna.hue ?? 30, ah = dna.accentHue ?? h + 150;
  if (kind === 'mound') mound(g, r); else if (kind === 'nest') nest(g, r); else if (kind === 'reef') reef(g, r); else bones(g, r, size);
  const pixels = finish(g, 2), pal = [];
  pal[ROLE.NONE] = null; pal[ROLE.EYE] = [245, 245, 235];
  if (kind === 'bones') { pal[ROLE.OUTLINE] = [70, 64, 60]; pal[S] = [150, 140, 126]; pal[M] = [226, 218, 200]; pal[ROLE.LIGHT] = [246, 242, 230]; pal[A] = [200, 190, 170]; }
  else if (kind === 'reef') { pal[ROLE.OUTLINE] = hsl(ah, 50, 16); pal[S] = hsl(ah + 10, 55, 36); pal[M] = hsl(ah, 62, 52); pal[ROLE.LIGHT] = hsl(ah - 8, 60, 68); pal[A] = hsl(h, 70, 66); pal[ROLE.GLOW] = hsl(h, 90, 76); }
  else { const base = kind === 'nest' ? 34 : h; pal[ROLE.OUTLINE] = hsl(base, 30, 14); pal[S] = hsl(base, 26, 30); pal[M] = hsl(base, kind === 'nest' ? 34 : 22, kind === 'nest' ? 42 : 40); pal[ROLE.LIGHT] = hsl(base, 24, 54); pal[A] = kind === 'nest' ? hsl(ah, 40, 82) : hsl(ah, 30, 56); }
  pal[HOLE] = [24, 18, 22];
  return { pixels, palette: pal };
}
