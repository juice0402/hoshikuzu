// 発明の部品（見た目だけ）：町の発明のはたらき（tech.js の FN）に合わせて、建物のわき・屋根・前に足す小さな物
// どれも「段（lv）・材料（PART の色）・エネルギー（en）・乱数 r」で形が変わる。1つの絵に決めない＝組み合わせで毎回ちがう
// 座標は建物の絵 64×64。base＝足もとの行（地面は 62）。光は左上（左のふちを明るく・右のふちを暗く）
import { ROLE } from './palette.js';
import { rect, ellipse, ellipseRing, line, poly, put, get } from './raster.js';
import { B_ROLE } from './building-materials.js';

// 文明の見た目で足す色の役わり（建物の 8〜16 のつづき。28〜31 は遺跡の草）
export const C_ROLE = { PART: 17, PART_D: 18, PART_L: 19, CROP: 20, CROP_D: 21, GLASS: 22, SPORE: 23, MYC: 24, MYC_D: 25, DEEP: 26 };
const { PART, PART_D, PART_L, CROP, CROP_D, GLASS, SPORE } = C_ROLE;
const { MAIN: M, ACCENT: AC, GLOW: GL, EYE } = ROLE;
const { WIN, DARK, TRIM, EARTH, EARTH_D, WATER, FOAM, ROOF_D, SMOKE } = B_ROLE;
const FACADE = [M, ROLE.SHADOW, ROLE.LIGHT, TRIM];

// 光は左上：箱の左の列を明るく、右の列を暗く
export function box(g, x0, y0, x1, y1, v = PART) {
  rect(g, x0, y0, x1, y1, v);
  if (x1 - x0 >= 2) { line(g, x0, y0, x0, y1, PART_L); line(g, x1, y0, x1, y1, PART_D); }
}
const smoke = (g, x, y, k = 1) => { ellipse(g, x, y, 1.6 * k, 1.3 * k, SMOKE); ellipse(g, x + 2, y - 3, 1.3 * k, 1.1 * k, SMOKE); };
const inside = (x, y) => x >= 1 && x <= 62 && y >= 1 && y <= 62;

// ---- わきに立つ物（x0〜x1 の中・足もと base）。描いたら true ----
export const SIDE = {
  // 風車（動かす：光・筋肉・火・電気）：段が低いと木の塔と布の羽根4枚、高いと細い柱と羽根3枚
  windmill(g, x0, x1, base, P) {
    const { r, lv } = P, cx = Math.round((x0 + x1) / 2);
    if (lv >= 4) {
      const hub = base - r.int(22, 28), L = Math.min(r.int(8, 11), cx - 1, 62 - cx, hub - 1);
      if (L < 6) return false;
      line(g, cx, base, cx, hub + 2, PART_L); line(g, cx + 1, base, cx + 1, hub + 2, PART);
      rect(g, cx - 1, hub - 1, cx + 2, hub + 1, PART);
      const a0 = r.next() * 2.09;
      for (let k = 0; k < 3; k++) { const a = a0 + k * 2.094; line(g, cx, hub, Math.round(cx + Math.cos(a) * L), Math.round(hub + Math.sin(a) * L), PART_L); }
      put(g, cx + 1, hub - 2, WIN);
      return true;
    }
    const top = base - r.int(13, 17), hy = top - 2, L = Math.min(r.int(7, 9), cx - 1, 62 - cx, hy - 1);
    if (L < 5) return false;
    poly(g, [[cx - 3, base], [cx + 3, base], [cx + 1, top], [cx - 1, top]], PART);
    line(g, cx - 3, base, cx - 1, top, PART_L); line(g, cx + 3, base, cx + 1, top, PART_D);
    poly(g, [[cx - 3, top], [cx + 3, top], [cx, top - 3]], ROOF_D);
    rect(g, cx - 1, base - 3, cx, base, DARK);
    const rot = r.chance(0.5) ? 0.785 : 0.35;
    for (let k = 0; k < 4; k++) {
      const a = rot + k * 1.571, ex = Math.round(cx + Math.cos(a) * L), ey = Math.round(hy + Math.sin(a) * L);
      line(g, cx, hy, ex, ey, PART_D);
      const nx = -Math.sin(a), ny = Math.cos(a); // 布は羽根の片がわ
      line(g, Math.round(cx + Math.cos(a) * 3 + nx), Math.round(hy + Math.sin(a) * 3 + ny), Math.round(ex + nx), Math.round(ey + ny), SMOKE);
    }
    put(g, cx, hy, TRIM);
    return true;
  },
  // 水車（動かす・水：潮の力・水べの町）：水の溝の上で回る輪
  waterwheel(g, x0, x1, base, P) {
    const R = Math.min(P.r.int(5, 7), Math.floor((x1 - x0) / 2) - 1), cx = Math.round((x0 + x1) / 2), cy = base - R;
    if (R < 4) return false;
    rect(g, cx - R - 2, base - 1, cx + R + 2, base, WATER); put(g, cx - R - 1, base - 1, FOAM); put(g, cx + R, base - 1, FOAM);
    for (let k = 0; k < 8; k++) { const a = k * 0.785 + 0.2; put(g, Math.round(cx + Math.cos(a) * (R + 1)), Math.round(cy + Math.sin(a) * (R + 1)), PART_L); }
    ellipseRing(g, cx, cy, R, R, PART, null, 0.55);
    for (let k = 0; k < 4; k++) { const a = k * 0.785 + 0.2; line(g, Math.round(cx - Math.cos(a) * R), Math.round(cy - Math.sin(a) * R), Math.round(cx + Math.cos(a) * R), Math.round(cy + Math.sin(a) * R), PART_D); }
    line(g, cx - 2, base, cx, cy, TRIM); line(g, cx + 2, base, cx, cy, TRIM);
    rect(g, cx - 1, cy - 1, cx + 1, cy + 1, TRIM);
    return true;
  },
  // 水（水を引く）：段が低いと井戸、高いと脚の上の水の塔
  watertower(g, x0, x1, base, P) {
    const { r, lv } = P, cx = Math.round((x0 + x1) / 2);
    if (lv >= 3) {
      const tw = r.int(6, 8), legH = r.int(6, 10), th = r.int(5, 7), a = cx - (tw >> 1), b = a + tw, ty = base - legH;
      line(g, a + 1, base, a + 1, ty, PART_D); line(g, b - 1, base, b - 1, ty, PART_D); line(g, a + 1, base - 2, b - 1, ty + 1, PART_D);
      box(g, a, ty - th, b, ty);
      line(g, a, ty - th + 2, b, ty - th + 2, PART_D);
      ellipse(g, cx, ty - th, tw / 2, 2, ROOF_D, (x, y) => y <= ty - th);
      if (b + 1 <= 62) line(g, b + 1, ty - 1, b + 1, base, TRIM);
      return true;
    }
    rect(g, cx - 3, base - 3, cx + 3, base, TRIM); line(g, cx - 2, base - 3, cx + 2, base - 3, DARK);
    line(g, cx - 3, base - 4, cx - 3, base - 9, PART_D); line(g, cx + 3, base - 4, cx + 3, base - 9, PART_D);
    poly(g, [[cx - 5, base - 9], [cx + 5, base - 9], [cx, base - 12]], ROOF_D);
    line(g, cx, base - 8, cx, base - 6, PART_D); rect(g, cx - 1, base - 5, cx + 1, base - 4, PART);
    return true;
  },
  // 灯り（明かり）：火なら かがり火、段が上がると腕のある街灯。1〜3本
  lamps(g, x0, x1, base, P) {
    const { r, lv, en } = P, n = Math.max(1, Math.min(3, Math.floor((x1 - x0 + 2) / 5)));
    const H = lv >= 4 ? r.int(8, 11) : r.int(5, 7);
    for (let i = 0; i < n; i++) {
      const x = Math.round(x0 + 1 + (i * (x1 - x0 - 2)) / Math.max(1, n - 1)), h = H - (i % 2) * 2;
      line(g, x, base, x, base - h, PART_D);
      if (en === 'fire' && lv < 4) { rect(g, x - 1, base - h, x + 1, base - h, PART); rect(g, x - 1, base - h - 2, x + 1, base - h - 1, WIN); put(g, x, base - h - 3, WIN); }
      else if (lv >= 4) { const d = x < 32 ? 1 : -1; line(g, x, base - h, x + d * 2, base - h, PART_D); rect(g, x + d * 2 - (d > 0 ? 0 : 1), base - h + 1, x + d * 2 + (d > 0 ? 1 : 0), base - h + 2, WIN); }
      else { rect(g, x - 1, base - h - 2, x + 1, base - h, WIN); line(g, x - 1, base - h - 3, x + 1, base - h - 3, TRIM); }
    }
    return true;
  },
  // 畑（育てる・食）：麦のすじ・丸い葉・つるの棚。ガラスを作れる町は温室になる
  field(g, x0, x1, base, P) {
    const { r, lv } = P, style = r.int(0, 2), W = x1 - x0;
    if (W < 7) return false;
    rect(g, x0, base - 1, x1, base, EARTH); for (let x = x0 + 1; x < x1; x += 3) put(g, x, base, EARTH_D);
    if (style === 0) for (let x = x0 + 1; x < x1; x += 2) { const h = r.int(2, 4); line(g, x, base - 2, x, base - 1 - h, CROP_D); put(g, x, base - 2 - h, CROP); }
    else if (style === 1) for (let x = x0 + 1; x + 2 <= x1; x += 3) { ellipse(g, x + 1, base - 3, 1.5, 1.4, CROP); put(g, x + 1, base - 2, CROP_D); if (r.chance(0.3)) put(g, x, base - 4, AC); }
    else {
      for (let x = x0 + 1; x < x1; x += 4) line(g, x, base - 2, x, base - 7, PART_D);
      line(g, x0 + 1, base - 7, x1 - 1, base - 7, PART_D);
      for (let x = x0 + 1; x < x1; x++) { const y = base - 3 - ((x * 7) % 4); line(g, x, base - 2, x, y, CROP, 1, 0); if ((x * 5) % 7 === 0) put(g, x, y, AC); }
    }
    if (P.glass && lv >= 4 && W >= 9) { // 温室：植物の上の空いた所だけガラス・骨は3本
      const cx = (x0 + x1) / 2, ry = Math.min(8, W * 0.6);
      ellipse(g, cx, base - 1, W / 2, ry, GLASS, (x, y) => y <= base - 2 && !get(g, x, y));
      for (const x of [x0 + 1, Math.round(cx), x1 - 1]) line(g, x, base - 2, x, Math.round(base - 1 - ry * Math.sqrt(Math.max(0, 1 - ((x - cx) / (W / 2)) ** 2))), PART_L);
    }
    return true;
  },
  // 調べる：望遠鏡のドーム（細いすき間と筒）
  observatory(g, x0, x1, base, P) {
    const cx = Math.round((x0 + x1) / 2), R = Math.min(5, Math.floor((x1 - x0) / 2));
    if (R < 3) return false;
    box(g, cx - R, base - 5, cx + R, base);
    ellipse(g, cx, base - 6, R, R - 1, PART_L, (x, y) => y <= base - 6);
    ellipse(g, cx + 1, base - 6, R - 1, R - 2, PART, (x, y) => y <= base - 6 && x > cx);
    line(g, cx, base - 6 - R + 2, cx, base - 6, DARK);
    line(g, cx, base - 7, cx + (P.r.chance(0.5) ? 4 : -4), base - 11, PART_D, 2);
    put(g, cx - 2, base - 3, WIN);
    return true;
  },
  // 倉（たくわえる）：段が低いとたる、ふつうは筒の倉、高いと脚の上の丸いタンク
  silo(g, x0, x1, base, P) {
    const { r, lv } = P, cx = Math.round((x0 + x1) / 2);
    if (lv < 2) {
      for (const [dx, dy] of [[-2, 0], [2, 0], [0, -4]]) { box(g, cx + dx - 1, base + dy - 3, cx + dx + 1, base + dy, PART_D); put(g, cx + dx, base + dy - 2, PART_L); }
      return true;
    }
    if (lv >= 5 && r.chance(0.5)) {
      const R = 4, cy = base - 6 - R;
      line(g, cx - 3, base, cx - 2, cy + 2, PART_D); line(g, cx + 3, base, cx + 2, cy + 2, PART_D);
      ellipse(g, cx, cy, R, R, PART); ellipse(g, cx - 1, cy - 1, 1.5, 1.5, PART_L); line(g, cx - R, cy, cx + R, cy, PART_D);
      return true;
    }
    const w = r.int(5, 7), h = r.int(11, 17), a = cx - (w >> 1), b = a + w;
    box(g, a, base - h, b, base);
    for (let y = base - h + 3; y < base; y += 4) line(g, a, y, b, y, PART_D);
    ellipse(g, (a + b) / 2, base - h, w / 2, 2.5, ROOF_D, (x, y) => y <= base - h);
    rect(g, a + 1, base - 3, a + 2, base, DARK);
    return true;
  },
  // 金属を作る：炉（光る口）と高い煙突。ガラスを作る：丸いかまと立てかけたガラス板
  furnace(g, x0, x1, base, P) {
    const cx = Math.round((x0 + x1) / 2), top = base - 6;
    poly(g, [[cx - 4, base], [cx + 4, base], [cx + 3, top], [cx - 3, top]], PART_D);
    line(g, cx - 4, base, cx - 3, top, PART);
    rect(g, cx - 1, base - 2, cx + 1, base, GL); put(g, cx, base - 3, GL);
    const sx = cx + 1, st = top - P.r.int(6, 10);
    rect(g, sx, st, sx + 2, top, TRIM); line(g, sx - 1, st, sx + 3, st, ROOF_D);
    if (inside(sx + 2, st - 6)) smoke(g, sx + 1, st - 3);
    put(g, sx + 1, st - 1, GL);
    return true;
  },
  kiln(g, x0, x1, base, P) {
    const cx = Math.round((x0 + x1) / 2) - 1;
    ellipse(g, cx, base, 4, 5, PART_D, (x, y) => y <= base);
    ellipse(g, cx - 1, base - 2, 2, 3, PART, (x, y) => y <= base - 2);
    rect(g, cx - 1, base - 1, cx + 1, base, GL);
    rect(g, cx - 1, base - 7, cx + 1, base - 5, TRIM);
    for (const dx of [5, 7]) if (cx + dx + 1 <= Math.min(62, x1 + 1)) { rect(g, cx + dx, base - 5, cx + dx + 1, base, GLASS); put(g, cx + dx, base - 5, PART_L); }
    return true;
  },
  // 運ぶ：段が低いと三脚の滑車、高いと格子の柱と腕のクレーン（荷が下がる）
  crane(g, x0, x1, base, P) {
    const { r, lv, side } = P, cx = Math.round((x0 + x1) / 2), d = side === 'L' ? 1 : -1;
    if (lv < 3) {
      const t = base - 9;
      line(g, cx - 3, base, cx, t, PART_D); line(g, cx + 3, base, cx, t, PART_D);
      line(g, cx, t, cx, base - 4, PART_L); box(g, cx - 1, base - 3, cx + 1, base - 1, PART);
      return true;
    }
    const H = r.int(16, 22), t = base - H, J = Math.min(r.int(9, 13), d > 0 ? 61 - cx : cx - 2);
    if (t < 3 || J < 6) return false;
    line(g, cx, base, cx, t, PART_D); line(g, cx + 2, base, cx + 2, t, PART_D);
    for (let y = base - 1, k = 0; y > t + 1; y -= 3, k++) line(g, cx + (k % 2 ? 2 : 0), y, cx + (k % 2 ? 0 : 2), y - 3, PART);
    const cw = d > 0 ? Math.max(1, cx - 3) : Math.min(61, cx + 5); // うしろのおもり
    line(g, cw, t, cx + 1 + J * d, t, PART_D); line(g, cx + 1, t - 2, cx + 1 + J * d, t, PART_L);
    rect(g, cw, t, cw + 1, t + 2, TRIM);
    const hx = cx + 1 + (J - 2) * d, hy = t + r.int(5, 8);
    line(g, hx, t + 1, hx, hy, PART_D); box(g, hx - 1, hy + 1, hx + 1, hy + 3, PART);
    return true;
  },
  // 飛ぶ：つなぎとめる柱と、つながれた気球（段が高いと細長い飛行船）
  mooring(g, x0, x1, base, P) {
    const { r, lv, side } = P, cx = Math.round((x0 + x1) / 2), H = r.int(12, 16), t = base - H;
    const rx = lv >= 4 ? 7 : 4, ry = lv >= 4 ? 3 : 4, bx = Math.max(rx + 2, Math.min(61 - rx - (lv >= 4 ? 3 : 0), cx + (side === 'L' ? -3 : 3))), by = t - 7;
    if (by - ry < 2) return false;
    line(g, cx, base, cx, t, PART_D); line(g, cx + 1, base, cx + 1, t + 2, PART); rect(g, cx - 1, t, cx + 2, t, TRIM);
    line(g, cx, t, bx, by + ry + 2, PART_D);
    ellipse(g, bx, by, rx, ry, AC); ellipse(g, bx - 1, by - 1, rx - 2, ry - 2, PART_L, (x, y) => y < by);
    line(g, bx - rx + 1, by, bx + rx - 1, by, ROOF_D);
    if (lv >= 4) poly(g, [[bx + rx - 1, by], [bx + rx + 2, by - 3], [bx + rx + 2, by + 1]], ROOF_D);
    box(g, bx - 1, by + ry + 1, bx + 1, by + ry + 2, PART_D);
    return true;
  },
  // 治す：薬草の鉢（花）と、命の力の町は光るさや
  herbs(g, x0, x1, base, P) {
    const n = Math.max(1, Math.min(2, Math.floor((x1 - x0 + 1) / 6)));
    for (let i = 0; i < n; i++) {
      const x = x0 + i * 6;
      box(g, x, base - 2, x + 4, base, PART_D);
      ellipse(g, x + 1, base - 4, 1.5, 1.6, CROP); ellipse(g, x + 3.5, base - 5, 1.4, 2.2, CROP_D);
      put(g, x + 1, base - 5, EYE); put(g, x + 4, base - 7, AC);
    }
    if (P.en === 'bio') { const x = x0 + n * 6 - 1; if (x + 2 <= x1 + 2) { line(g, x, base, x, base - 5, CROP_D); ellipse(g, x, base - 7, 1.5, 2, SPORE); } }
    return true;
  },
  // 食：土のかまど（光る口）と、干し物のさお
  oven(g, x0, x1, base, P) {
    const cx = x0 + 4;
    ellipse(g, cx, base, 4, 4, EARTH, (x, y) => y <= base); ellipse(g, cx + 1, base - 1, 2, 2, EARTH_D, (x, y) => x > cx && y <= base);
    rect(g, cx - 1, base - 1, cx + 1, base, GL);
    if (P.r.chance(0.6)) smoke(g, cx, base - 7, 0.9);
    if (x1 - x0 >= 11) {
      const a = cx + 6, b = Math.min(x1, a + 6);
      line(g, a, base, a, base - 7, PART_D); line(g, b, base, b, base - 7, PART_D); line(g, a, base - 7, b, base - 7, PART_D);
      for (let x = a + 2; x < b; x += 2) line(g, x, base - 6, x, base - 5, AC);
    }
    return true;
  },
  // すみか：となりに建てたした小屋（文明の色・片流れの屋根・小窓）
  annex(g, x0, x1, base, P) {
    const { r, side } = P, w = Math.min(x1 - x0, r.int(7, 10)), h = r.int(7, 10), a = side === 'L' ? x1 - w : x0, b = a + w;
    rect(g, a, base - h, b, base, M);
    const hi = side === 'L' ? b : a, lo = side === 'L' ? a : b;
    poly(g, [[lo - (side === 'L' ? 1 : -1), base - h + 1], [hi, base - h - 3], [hi, base - h], [lo - (side === 'L' ? 1 : -1), base - h + 2]], ROOF_D);
    rect(g, a + Math.round(w / 2) - 1, base - h + 3, a + Math.round(w / 2), base - h + 4, WIN);
    return true;
  },
};

// ---- 屋根の上（左のはし x・屋根の上の行 base）----
export const ROOFS = {
  // 伝える：段が低いと旗、ふつうは格子のアンテナ（上に灯り）、高いと皿
  antenna(g, x, base, P) {
    const { lv, r } = P;
    if (lv <= 2) { line(g, x, base, x, base - 9, PART_D); rect(g, x + 1, base - 9, x + 4, base - 7, AC); put(g, x + 5, base - 8, AC); return true; }
    if (lv <= 5) {
      const H = r.int(8, 11); // 12/12：小さな家の上で 家より高く見えないように（前は 9〜13）
      line(g, x, base, x, base - H, PART_D); line(g, x + 1, base, x + 1, base - H + 3, PART);
      for (let y = base - 3; y > base - H + 2; y -= 4) line(g, x - 1, y, x + 2, y, PART_D);
      put(g, x, base - H - 1, WIN);
      return true;
    }
    line(g, x + 2, base, x + 2, base - 4, PART_D);
    ellipse(g, x + 2, base - 7, 4, 2.5, PART_L); ellipse(g, x + 3, base - 6, 2.5, 1.2, PART);
    line(g, x + 2, base - 7, x + 5, base - 11, PART_D); put(g, x + 5, base - 12, WIN);
    return true;
  },
  // 涼しく：屋根の換気の箱（すじ）か、回る羽根の口
  vents(g, x, base, P) {
    box(g, x, base - 3, x + 4, base); for (let k = x + 1; k <= x + 3; k += 2) line(g, k, base - 2, k, base, PART_D); line(g, x, base - 3, x + 4, base - 3, PART_L);
    if (P.lv >= 5) { ellipseRing(g, x + 2, base - 6, 2.5, 2.5, PART_D, null, 0.4); line(g, x, base - 8, x + 4, base - 4, PART_D); line(g, x, base - 4, x + 4, base - 8, PART_D); }
    return true;
  },
  // 暖める：煙突と煙（地熱なら白い湯気と光る口）
  chimney(g, x, base, P) {
    const h = P.r.int(5, 8);
    rect(g, x, base - h, x + 2, base, TRIM); line(g, x - 1, base - h, x + 3, base - h, ROOF_D);
    if (P.en === 'geo') put(g, x + 1, base - h + 1, GL);
    if (base - h - 6 >= 1) smoke(g, x + 1, base - h - 3, P.en === 'geo' ? 1.2 : 1);
    return true;
  },
  // きれいにする：光・電気・結晶はかたむいた板、ほかは屋根の上の草
  solar(g, x, base, P) {
    if (['sun', 'electric', 'crystal'].includes(P.en)) {
      line(g, x + 3, base, x + 3, base - 2, PART_D);
      poly(g, [[x, base - 2], [x + 7, base - 4], [x + 7, base - 6], [x, base - 4]], DARK);
      line(g, x, base - 4, x + 7, base - 6, PART_L); put(g, x + 3, base - 4, PART_L); put(g, x + 5, base - 4, PART_L);
      return true;
    }
    for (let k = 0; k < 7; k++) { const t = topAt(g, x + k, base - 6); if (t < 63) { put(g, x + k, t, CROP_D); if (k % 2 === 0) put(g, x + k, t - 1, CROP); } }
    return true;
  },
  // 調べる・考える：屋根の小さなドーム（考える町は光る格子・結晶なら光る芯）
  dome(g, x, base, P) {
    const cx = x + 3;
    if (P.fn === 'compute') {
      ellipse(g, cx, base, 3.5, 4, GLASS, (xx, y) => y <= base);
      for (let y = base - 3; y <= base; y += 2) line(g, cx - 2, y, cx + 2, y, GL, 1, GLASS);
      line(g, cx, base - 4, cx, base - 6, PART_D); put(g, cx, base - 7, GL);
      return true;
    }
    ellipse(g, cx, base, 3.5, 3.5, PART_L, (xx, y) => y <= base); ellipse(g, cx + 1, base, 2.5, 2.5, PART, (xx, y) => y <= base && xx > cx);
    line(g, cx, base - 3, cx, base - 1, DARK); line(g, cx, base - 2, cx + 3, base - 5, PART_D);
    return true;
  },
  // 灯り：屋根の上の灯台の火
  beacon(g, x, base) {
    rect(g, x + 1, base - 3, x + 3, base, TRIM); rect(g, x + 1, base - 6, x + 3, base - 4, WIN); line(g, x, base - 7, x + 4, base - 7, ROOF_D); put(g, x + 2, base - 8, ROOF_D);
    return true;
  },
};
// その列で y から下へ最初に描いてある行
function topAt(g, x, y) { for (let yy = Math.max(0, y); yy < 64; yy++) if (get(g, x, yy)) return yy; return 64; }

// ---- 前（建物の足もとを横切る）：守る＝柵・石垣・光の帯のある金属の壁。戸の前はあける ----
export function wall(g, xa, xb, base, P, gap) {
  const { r, lv } = P, H = lv >= 6 ? r.int(5, 6) : r.int(4, 5);
  for (let x = xa; x <= xb; x++) {
    if (gap && x >= gap[0] && x <= gap[1]) continue;
    if (lv < 3) { const h = H - (x % 2); line(g, x, base, x, base - h, x % 3 === 0 ? PART_D : PART); if (x % 2 === 0) put(g, x, base - h - 1, PART_L); continue; }
    const merlon = lv < 6 && Math.floor((x - xa) / 2) % 2 === 0;
    line(g, x, base, x, base - H - (merlon ? 1 : 0), PART);
    put(g, x, base - H - (merlon ? 1 : 0), PART_L);
    if (lv < 6 && (x + (base % 2)) % 4 === 0) put(g, x, base - 2, PART_D);
    if (lv >= 6 && x % 3 !== 0) put(g, x, base - H + 2, GL);
  }
  line(g, xa, base - 1, xb, base - 1, PART_D, 1, PART);
  if (gap) for (const x of [gap[0] - 1, gap[1] + 1]) if (x >= xa && x <= xb) { line(g, x, base, x, base - H - 2, PART_D); if (P.light) put(g, x, base - H - 3, WIN); }
  return true;
}

// ---- 壁につける物：もぐる＝丸い窓（金の輪）。水の上の柱の町は、床から下がる潜水の鐘 ----
export function porthole(g, x0, x1, y0, y1, r) {
  const fits = (x, y) => { for (let yy = y - 3; yy <= y + 3; yy++) for (let xx = x - 3; xx <= x + 3; xx++) if (!FACADE.includes(get(g, xx, yy))) return false; return true; };
  for (let t = 0; t < 30; t++) {
    const x = r.int(x0 + 3, x1 - 3), y = r.int(y0 + 3, y1 - 3);
    if (!fits(x, y)) continue;
    ellipse(g, x, y, 2.5, 2.5, TRIM); ellipse(g, x, y, 1.5, 1.5, WIN); put(g, x - 1, y - 1, EYE);
    return true;
  }
  return false;
}
export function divingBell(g, sx, y1, P) {
  const cx = sx + 6, top = y1 + 3, by = Math.min(58, top + P.r.int(5, 8));
  line(g, cx, top, cx, by - 3, PART_D);
  ellipse(g, cx, by, 3, 3, PART, (x, y) => y <= by); rect(g, cx - 3, by, cx + 3, by + 1, PART_D); put(g, cx - 1, by - 1, GL);
  return true;
}
