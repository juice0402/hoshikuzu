// 見えない所にくらす町（見た目だけ）：64×64
//   地下の町：地上に見えるのは 入り口（丘の大きな口と階段・中から明かり）・たて穴（やぐらと綱）・換気の口（湯気）・明かりとり（ガラス）・階段の小屋
//   深い海の町：海面（WL の行）から上に 塔・浮き・浮かぶ床、下に ドーム・管・明かり。泡は view が動かす（fx.bubbles・fx.wl）
//   形はどれも 部品の組み合わせ（文明の素材×手のあるなし×発明×乱数）。同じ町・同じ発明なら同じ絵
import { makeRng } from '../core/rng.js';
import { ROLE } from './palette.js';
import { makeGrid, rect, ellipse, ellipseRing, line, poly, put, get, recolor, finish } from './raster.js';
import { B_ROLE } from './building-materials.js';
import { buildingPalette } from './building.js';
import { civPalette } from './building-civ.js';
import { C_ROLE, SIDE, ROOFS, box } from './building-techparts.js';

const { MAIN: M, SHADOW: SH, LIGHT: LI, ACCENT: AC, GLOW: GL, EYE } = ROLE;
const { WIN, DARK, TRIM, EARTH, EARTH_D, WATER, FOAM, ROOF_D, SMOKE } = B_ROLE;
const { PART, PART_D, PART_L, CROP, CROP_D, GLASS, SPORE, DEEP } = C_ROLE;
export const DEEP_WL = 34; // 深い海の絵の海面の行（下の 29 行が海の中）
export const UNDER_KINDS = ['gate', 'shaft', 'vents', 'skylight', 'hut'];
export const DEEP_KINDS = ['spire', 'domes', 'float'];

// 入り口の形：半円の上と四角の下（低くて広い口は、だ円）
function arch(g, cx, bottom, hw, h, v) {
  if (h <= hw + 1) { ellipse(g, cx, bottom, hw, h, v, (x, y) => y <= bottom); return; }
  ellipse(g, cx, bottom - h + hw, hw, hw, v, (x, y) => y <= bottom - h + hw);
  rect(g, cx - hw, bottom - h + hw, cx + hw, bottom, v);
}
const topAt = (g, x) => { for (let y = 0; y < 64; y++) if (g[y][x]) return y; return 64; };

// ---- 地下の町 ----
const UNDER = {
  // 丘にあいた大きな入り口：素材の枠・奥へおりる階段・奥の明かり。丘の横に明かりのもれる丸窓
  gate(g, cu, L, P, fx) {
    const { r } = P, rx = r.int(26, 30), ry = r.int(15, 19), mt = 62 - ry;
    ellipse(g, 32, 63, rx, ry + 1, EARTH, (x, y) => y <= 62);
    recolor(g, EARTH, EARTH_D, Math.round(32 + rx * 0.45), 0, 63, 62);
    for (let i = 0; i < 6; i++) { const x = r.int(10, 54), y = r.int(mt + 3, 61); if (get(g, x, y) === EARTH) put(g, x, y, EARTH_D); }
    for (let x = 32 - rx + 3; x <= 32 + rx - 3; x += r.int(2, 4)) { const t = topAt(g, x); if (t < 62) put(g, x, t - 1, (x % 3) ? CROP_D : CROP); }
    const ox = 32 + r.int(-5, 5), hw = cu.hands ? r.int(6, 7) : r.int(8, 10), oh = Math.min(ry + 1, cu.hands ? r.int(11, 14) : r.int(7, 9));
    const mat = cu.material;
    if (mat === 'machine') { rect(g, ox - hw - 2, 62 - oh - 2, ox + hw + 2, 62, TRIM); for (let x = ox - hw - 2; x <= ox + hw + 2; x++) if ((x + 62 - oh) % 4 < 2) put(g, x, 62 - oh - 1, AC); }
    else if (mat === 'crystal') {
      arch(g, ox, 62, hw + 2, oh + 2, M);
      for (const d of [-1, 1]) poly(g, [[ox + d * (hw + 1), 62], [ox + d * (hw + 4), 62], [ox + d * (hw + 5), 62 - oh - 4], [ox + d * (hw + 2), 62 - oh]], M);
      for (const d of [-1, 1]) line(g, ox + d * (hw + 3), 61, ox + d * (hw + 4), 62 - oh - 2, GL);
    } else if (mat === 'fungus') {
      arch(g, ox, 62, hw + 2, oh + 2, M);
      ellipse(g, ox, 62 - oh - 2, hw + 6, 3.5, AC, (x, y) => y <= 62 - oh - 1);
      line(g, ox - hw - 4, 62 - oh - 1, ox + hw + 4, 62 - oh - 1, ROOF_D);
      for (let k = -1; k <= 1; k++) { put(g, ox + k * (hw + 2), 62 - oh - 3, SPORE); fx.spores.push([ox + k * (hw + 2), 62 - oh - 4]); }
    } else if (mat === 'shell') { arch(g, ox, 62, hw + 3, oh + 3, LI); for (let k = -2; k <= 2; k++) line(g, ox, 62 - oh / 2, ox + k * (hw + 2), 62 - oh - 2, SH, 1, LI); }
    else { arch(g, ox, 62, hw + 2, oh + 2, TRIM); for (let k = 0; k < 7; k++) { const a = Math.PI * (k / 6), x = Math.round(ox - Math.cos(a) * (hw + 1)), y = Math.round(62 - oh + hw - Math.sin(a) * (hw + 1)); if (get(g, x, y) === TRIM) put(g, x, y, SH); } }
    if (mat === 'machine') rect(g, ox - hw, 62 - oh, ox + hw, 62, DARK); else arch(g, ox, 62, hw, oh, DARK);
    // 奥へおりる階段（手前ほど広い）と、奥からの明かり
    for (let k = 0; k < 3; k++) { const y = 62 - k * 2, w = hw - 1 - k * 2; if (w >= 1) line(g, ox - w, y, ox + w, y, k === 2 ? WIN : SH); }
    ellipse(g, ox, 62 - Math.round(oh * 0.55), Math.max(1, hw * 0.3), 1.4, WIN, (x, y) => get(g, x, y) === DARK);
    if (mat === 'machine') { box(g, ox - hw, 62 - oh, ox - hw + 2, 62, PART); box(g, ox + hw - 2, 62 - oh, ox + hw, 62, PART); }
    // 丘の横の丸窓（明かりがもれる）：段が上がると多い
    for (let k = 0, n = 1 + Math.min(2, Math.floor(P.lv / 3)); k < n; k++) {
      const x = r.int(32 - rx + 6, 32 + rx - 6), y = r.int(mt + 4, 58);
      if (Math.abs(x - ox) < hw + 6) continue;
      if ([[0, 0], [-2, 0], [2, 0], [0, -2], [0, 2]].every(([dx, dy]) => [EARTH, EARTH_D].includes(get(g, x + dx, y + dy)))) { ellipse(g, x, y, 1.6, 1.6, TRIM); put(g, x, y, WIN); }
    }
    P.gate = { x0: ox - hw - 3, x1: ox + hw + 3 };
  },
  // たて穴：地面の丸い口（下から明かり）と、やぐら・車輪・綱（段が低いと柵だけ）
  shaft(g, cu, L, P) {
    const { r, lv } = P, cx = 32 + r.int(-4, 4), rx = r.int(7, 10), cy = 59;
    ellipse(g, cx, cy, rx + 2, 3.6, TRIM, (x, y) => y <= 62);
    ellipse(g, cx, cy, rx, 2.2, DARK);
    line(g, cx - rx + 3, cy + 1, cx + rx - 3, cy + 1, WIN);
    if (lv >= 2 || L.fns.carry || L.fns.move) {
      const top = cy - r.int(16, 22);
      line(g, cx - rx, cy - 1, cx - 1, top, PART); line(g, cx + rx, cy - 1, cx + 1, top, PART_D);
      for (let y = cy - 5; y > top + 3; y -= 5) { const k = (cy - y) / (cy - top), w = Math.round(rx * (1 - k)); line(g, cx - w, y, cx + w, y, PART_D); }
      ellipseRing(g, cx, top - 2, 3, 3, PART_D, null, 0.3); put(g, cx, top - 2, TRIM);
      line(g, cx + 3, top - 2, cx + 3, cy - 1, PART_D);
      if (lv >= 5) { box(g, cx + 1, cy - 10, cx + 5, cy - 6, PART); put(g, cx + 3, cy - 8, WIN); }
      put(g, cx, top - 6, WIN);
    } else for (const x of [cx - rx - 1, cx + rx + 1]) { line(g, x, cy, x, cy - 5, PART_D); line(g, x, cy - 4, cx, cy - 6, PART_L); }
  },
  // 換気の口：土から出た管（かさ・曲がり・ずん胴）と湯気。菌の町は胞子をふく。冷やす町は羽根の口
  vents(g, cu, L, P, fx) {
    const { r } = P, n = r.int(1, 3);
    for (let i = 0; i < n; i++) {
      const x = 32 + Math.round((i - (n - 1) / 2) * r.int(12, 16)) + r.int(-2, 2), h = r.int(7, 14), style = r.int(0, 2);
      ellipse(g, x, 63, 5, 3, EARTH, (xx, y) => y <= 62); put(g, x + 3, 61, EARTH_D);
      if (cu.material === 'fungus') {
        rect(g, x - 1, 62 - h, x + 1, 61, M); ellipse(g, x, 62 - h, 3, 1.6, AC, (xx, y) => y <= 62 - h); put(g, x, 62 - h - 1, SPORE);
        fx.spores.push([x, 62 - h - 2]); continue;
      }
      box(g, x - 1, 62 - h, x + 1, 61);
      if (style === 0) ellipse(g, x, 62 - h, 3, 1.8, ROOF_D, (xx, y) => y <= 62 - h + 1);
      else if (style === 1) { rect(g, x - 1, 62 - h - 2, x + 4, 62 - h, PART); put(g, x + 4, 62 - h - 1, DARK); }
      else rect(g, x - 2, 62 - h - 1, x + 2, 62 - h, PART_D);
      if (62 - h - 8 >= 1 && (L.fns.warmth || L.fns.smelt || L.en === 'geo' || style !== 1)) { ellipse(g, x + 1, 62 - h - 4, 1.6, 1.3, SMOKE); ellipse(g, x + 3, 62 - h - 7, 1.3, 1.1, SMOKE); }
    }
    if (L.fns.cool && P.lv >= 3) { const x = r.chance(0.5) ? 10 : 54; ellipse(g, x, 60, 4, 2, PART_D); line(g, x - 3, 60, x + 3, 60, PART_L); line(g, x, 58, x, 62, PART_L); }
  },
  // 明かりとり：地面のガラス（下の明かりが見える）。段が高いとガラスのドーム、ガラスがなければ格子
  skylight(g, cu, L, P) {
    const { r } = P, cx = 32 + r.int(-4, 4), hw = r.int(9, 12);
    poly(g, [[cx - hw - 1, 62], [cx + hw + 1, 62], [cx + hw - 1, 57], [cx - hw + 1, 57]], TRIM);
    poly(g, [[cx - hw + 1, 61], [cx + hw - 1, 61], [cx + hw - 2, 58], [cx - hw + 2, 58]], L.glass ? GLASS : DARK);
    for (let x = cx - hw + 3; x <= cx + hw - 3; x += 3) { line(g, x, 58, x, 61, L.glass ? PART_L : PART_D); put(g, x + 1, 60, WIN); put(g, x + 1, 59, WIN); }
    if (L.glass && P.lv >= 5) {
      ellipse(g, cx, 57, hw - 3, 7, GLASS, (x, y) => y <= 57 && !get(g, x, y));
      for (const k of [-0.6, 0, 0.6]) { const x = Math.round(cx + k * (hw - 3)); line(g, x, 57, x, Math.round(57 - 7 * Math.sqrt(1 - k * k)), PART_L); }
      ellipse(g, cx, 56, 2, 1.5, WIN);
    }
  },
  // 階段の小屋：地下へおりる口をおおう小さな建物（素材の色・中の階段に明かり）
  hut(g, cu, L, P, fx) {
    const { r } = P, cx = 32 + r.int(-6, 6), w = r.int(6, 8), h = r.int(7, 10);
    if (cu.material === 'fungus') {
      rect(g, cx - w + 2, 62 - h, cx + w - 2, 62, M); ellipse(g, cx, 62 - h, w + 2, 4, AC, (x, y) => y <= 62 - h + 1);
      put(g, cx - 2, 62 - h - 2, SPORE); fx.spores.push([cx, 62 - h - 4]);
    } else {
      rect(g, cx - w, 62 - h, cx + w, 62, M);
      poly(g, [[cx - w - 2, 62 - h], [cx + w + 2, 62 - h], [cx, 62 - h - r.int(4, 6)]], ROOF_D);
    }
    arch(g, cx, 62, 2, 5, DARK); line(g, cx - 1, 62, cx + 1, 62, WIN); put(g, cx, 60, WIN);
    for (const d of [-1, 1]) ellipse(g, cx + d * (w + 4), 63, 4, 2.5, EARTH, (x, y) => y <= 62);
  },
};

// 地下の町の1つ（kind は UNDER_KINDS）。地上に出ている物だけ・技術の部品を少し
export function drawUnder(cu, look, kind, key) {
  const g = makeGrid(64), r = makeRng('civ-under', cu.seed, key, look.sig), fx = { spores: [], bubbles: [] };
  const P = { r, lv: look.lv, en: look.en, glass: look.glass, light: !!look.fns.light };
  (UNDER[kind] || UNDER.hut)(g, cu, look, P, fx);
  // 地上に出す発明：伝える＝丘の上のアンテナ・明かり＝入り口の灯り・育てる＝わきの畑
  if (look.fns.talk && kind !== 'shaft') { const x = r.int(20, 40), t = topAt(g, x); if (t > 16 && t < 62) { P.fn = 'talk'; ROOFS.antenna(g, x, t - 1, P); } }
  if (look.fns.light && kind === 'gate' && P.gate) { for (const [a, b] of [[P.gate.x0 - 5, P.gate.x0 - 1], [P.gate.x1 + 1, P.gate.x1 + 5]]) if (a >= 1 && b <= 62) SIDE.lamps(g, a, b, 62, { ...P, r: makeRng('civ-under-lamp', key) }); }
  if ((look.fns.grow || look.fns.food) && kind !== 'gate') { const [a, b] = r.chance(0.5) ? [2, 14] : [49, 61]; if (!get(g, a, 61) && !get(g, b, 61) && !get(g, (a + b) >> 1, 61)) SIDE.field(g, a, b, 62, P); }
  return { pixels: finish(g), palette: civPalette(buildingPalette(cu), cu, look), fx };
}

// ---- 深い海の町（海面 WL・下は海の中）----
const W0 = DEEP_WL;
function dome(g, cx, cy, rw, rh, fx, r) {
  ellipse(g, cx, cy, rw, rh, GLASS, (x, y) => y <= cy);
  ellipseRing(g, cx, cy, rw, rh, PART_L, (x, y) => y <= cy, 0.7);
  for (const k of [-0.5, 0.5]) { const x = Math.round(cx + k * rw); line(g, x, cy, x, Math.round(cy - rh * Math.sqrt(1 - k * k)), PART_L); }
  // 中の明かり（いつも光る）と小さな建物のかげ
  for (let x = Math.round(cx - rw + 3); x <= cx + rw - 3; x += r.int(3, 5)) { const h = r.int(3, Math.max(3, Math.round(rh * 0.7))); rect(g, x, cy - h, x + 1, cy, M); rect(g, x, cy - h + 1, x + 1, cy - h + 2, DEEP); }
  rect(g, cx - rw, cy, cx + rw, cy + 1, PART_D);
  fx.bubbles.push([Math.round(cx), Math.round(cy - rh)]);
  (fx.glows || (fx.glows = [])).push([Math.round(cx), Math.round(cy - rh * 0.45), rw]); // 海の中のにじむ明かり（view）
}
const DEEPK = {
  // 海から出た塔：海の中は大きなドーム、海面に浮きの輪と波、上に見張り台と灯り
  spire(g, cu, L, P, fx) {
    const { r } = P, cx = 32 + r.int(-3, 3), H = r.int(14, 22), tw = r.int(2, 3);
    dome(g, cx, 61, r.int(13, 17), r.int(9, 12), fx, r);
    rect(g, cx - tw, W0 - H, cx + tw, 50, M);
    for (let y = W0 + 4; y < 50; y += 5) { put(g, cx, y, DEEP); fx.bubbles.push([cx + tw + 1, y]); }
    for (let y = W0 - H + 4; y < W0 - 1; y += 4) put(g, cx, y, WIN);
    rect(g, cx - tw - 3, W0 - H + 2, cx + tw + 3, W0 - H + 3, TRIM);
    poly(g, [[cx - tw - 1, W0 - H], [cx + tw + 1, W0 - H], [cx, W0 - H - 4]], ROOF_D);
    put(g, cx, W0 - H - 5, WIN);
    ellipse(g, cx, W0, tw + 5, 1.6, TRIM); for (const d of [-1, 1]) { put(g, cx + d * (tw + 7), W0, FOAM); put(g, cx + d * (tw + 8), W0 + 1, FOAM); }
    if (L.fns.talk && W0 - H - 13 >= 1) ROOFS.antenna(g, cx + tw + 2, W0 - H + 1, P);
  },
  // 海の中のドームの町：2〜3のドームを管でつなぐ。海面には浮き（しま模様と灯り）が1つだけ
  domes(g, cu, L, P, fx) {
    const { r } = P, n = r.int(2, 3), xs = n === 2 ? [20, 44] : [13, 32, 51];
    xs.forEach((x, i) => dome(g, x + r.int(-2, 2), 61 - (i % 2) * 3, r.int(7, 9), r.int(6, 8), fx, r));
    for (let i = 0; i + 1 < xs.length; i++) { rect(g, xs[i], 54, xs[i + 1], 56, PART); line(g, xs[i], 54, xs[i + 1], 54, PART_L); for (let x = xs[i] + 3; x < xs[i + 1] - 2; x += 4) put(g, x, 55, DEEP); }
    const bx = r.pick(xs) + r.int(-3, 3);
    line(g, bx, W0 + 2, bx, 52, PART_D);
    ellipse(g, bx, W0, 3, 2.5, AC); line(g, bx - 3, W0, bx + 3, W0, EYE);
    line(g, bx, W0 - 3, bx, W0 - 6, PART_D); put(g, bx, W0 - 7, WIN);
    put(g, bx - 4, W0 + 1, FOAM); put(g, bx + 4, W0 + 1, FOAM);
  },
  // 浮かぶ床：海面の床（小屋・クレーン）と、海の底のドームへおりる管
  float(g, cu, L, P, fx) {
    const { r } = P, cx = 32 + r.int(-4, 4), hw = r.int(12, 16);
    for (const d of [-1, 1]) ellipse(g, cx + d * (hw - 3), W0 + 2, 3, 2, PART_D);
    rect(g, cx - hw, W0 - 1, cx + hw, W0, TRIM);
    const hx = cx + r.int(-6, 2);
    rect(g, hx - 4, W0 - 8, hx + 4, W0 - 2, M); line(g, hx - 5, W0 - 9, hx + 5, W0 - 9, ROOF_D); rect(g, hx - 2, W0 - 6, hx - 1, W0 - 5, WIN); rect(g, hx + 1, W0 - 6, hx + 2, W0 - 5, WIN);
    if (L.fns.carry) SIDE.crane(g, cx + hw - 8, cx + hw - 1, W0 - 2, { ...P, lv: Math.max(3, P.lv), side: 'R' });
    else if (L.fns.talk) ROOFS.antenna(g, cx + hw - 4, W0 - 2, P);
    rect(g, cx - 1, W0 + 1, cx + 1, 51, GLASS); line(g, cx - 1, W0 + 1, cx - 1, 51, PART_L); line(g, cx + 1, W0 + 1, cx + 1, 51, PART_D);
    box(g, cx - 1, W0 + 8, cx + 1, W0 + 10, PART); put(g, cx, W0 + 9, DEEP);
    dome(g, cx, 61, r.int(10, 13), r.int(7, 9), fx, r);
    for (const d of [-1, 1]) { put(g, cx + d * (hw + 1), W0, FOAM); put(g, cx + d * (hw + 2), W0 + 1, FOAM); }
  },
};
export function drawDeep(cu, look, kind, key) {
  const g = makeGrid(64), r = makeRng('civ-deep', cu.seed, key, look.sig), fx = { spores: [], bubbles: [], wl: W0 };
  (DEEPK[kind] || DEEPK.spire)(g, cu, look, { r, lv: look.lv, en: look.en, glass: true, light: !!look.fns.light }, fx);
  return { pixels: finish(g), palette: civPalette(buildingPalette(cu), cu, look), fx };
}
