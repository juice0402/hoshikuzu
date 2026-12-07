// 建物の素材の形の文法（04 の 7）：本体・屋根・とがり屋根（祈りの塔）・表面の模様
// 石＝積んだ石と段の屋根／菌類＝育つかさの屋根・有機的な曲面／結晶＝角ばった柱・光が透ける筋
// 機械＝継ぎ目・パネル／殻＝巻き貝のうず・放射の筋
import { ROLE } from './palette.js';
import { rect, ellipse, ellipseRing, line, poly, put, get, recolor, dropTo } from './raster.js';

// 建物で足す色の役わり（palette は配列なので 8 以降を足す）
export const B_ROLE = { WIN: 8, DARK: 9, TRIM: 10, EARTH: 11, EARTH_D: 12, WATER: 13, FOAM: 14, ROOF_D: 15, SMOKE: 16 };
const { MAIN: M, SHADOW: SH, LIGHT: LI, ACCENT: AC, GLOW: GL } = ROLE;
const { TRIM, ROOF_D, DARK } = B_ROLE;

// overhang＝本体の外へ出る幅（屋根のひさし・かさ・横の結晶）。tower／lookout＝見張りの塔の柱と上の部屋の形
export const MATERIAL_SPEC = {
  stone: { bodies: ['block', 'tapered', 'tiered'], roofs: ['gable', 'dome', 'stepped'], door: 'arch', energy: 'orb', decor: ['banner', 'lamp', 'pillars', 'emblem'], overhang: 3, sat: [8, 28], light: [46, 58], tower: 'block', lookout: 'block' },
  fungus: { bodies: ['stalk', 'bulb', 'gourd'], roofs: ['cap', 'twincap', 'shelf'], door: 'round', energy: 'bulb', decor: ['spots', 'glowcap', 'vines', 'emblem'], overhang: 6, sat: [28, 58], light: [50, 60], tower: 'stalk', lookout: 'bulb' },
  crystal: { bodies: ['prism', 'shard', 'cluster'], roofs: ['spike', 'crown', 'facet'], door: 'pointed', energy: 'prism', decor: ['shards', 'glowline', 'lamp', 'emblem'], overhang: 5, sat: [40, 70], light: [50, 60], tower: 'prism', lookout: 'prism' },
  machine: { bodies: ['box', 'cylinder', 'capsule'], roofs: ['flat', 'dish', 'vent'], door: 'slide', energy: 'coil', decor: ['antenna', 'pipe', 'vent', 'emblem'], overhang: 2, sat: [6, 22], light: [44, 56], tower: 'cylinder', lookout: 'box' },
  shell: { bodies: ['dome', 'conch', 'egg'], roofs: ['spiral', 'ridge', 'horns'], door: 'oval', energy: 'pearl', decor: ['spikes', 'pearl', 'ridges', 'emblem'], overhang: 3, sat: [22, 48], light: [54, 62], tower: 'dome', lookout: 'egg' },
};

// 行ごとに、いちばん左の MAIN から left 個を明るく、いちばん右から right 個を影に（面の向き）
export function shadeSides(g, y0, y1, left, right) {
  for (let y = y0; y <= y1; y++) {
    const row = g[y];
    if (!row) continue;
    const a = row.indexOf(M), b = row.lastIndexOf(M);
    if (a < 0) continue;
    for (let k = 0; k < right && b - k >= a; k++) if (row[b - k] === M) row[b - k] = SH;
    for (let k = 0; k < left && a + k < b - right; k++) if (row[a + k] === M) row[a + k] = LI;
  }
}
// その行の、いちばん左（side=-1）／右（side=1）の描いてある x
export function rowEdge(g, y, side) {
  const row = g[Math.round(y)] ?? [];
  if (side < 0) return row.findIndex((v) => v);
  for (let x = row.length - 1; x >= 0; x--) if (row[x]) return x;
  return -1;
}
const shadeRoof = (g, fromX, yTop, yBot) => recolor(g, AC, ROOF_D, Math.floor(fromX) + 1, Math.round(yTop), 63, Math.round(yBot));
function glowSpots(g, r, n, x0, x1, y0, y1, on = AC) {
  for (let i = 0, t = 0; i < n && t < 80; t++) {
    const x = r.int(Math.round(x0), Math.round(x1)), y = r.int(Math.round(y0), Math.round(y1));
    if (get(g, x, y) === on && get(g, x + 1, y) === on && get(g, x, y - 1) === on && get(g, x, y + 1) === on && get(g, x + 2, y) === on) { rect(g, x, y, x + 1, y, GL); i++; }
  }
}
function shard(g, bx, by, hw, h, tilt, v) {
  const tip = by - h, sh = tip + hw + 1;
  poly(g, [[bx - hw, by], [bx + hw, by], [bx + hw + tilt, sh], [bx + tilt, tip], [bx - hw + tilt, sh]], v);
  line(g, bx - hw + 1, by - 1, bx - hw + 1 + tilt, sh, LI, 1, v);
}

// ---- 本体：c = { g, r, x0, x1, y0, y1, w, h, cx }。屋根を置く上の幅 [tx0, tx1] を返す ----
export const BODY = {
  stone(c, s) {
    const { g, x0, x1, y0, y1, h } = c;
    if (s === 'tapered') { poly(g, [[x0, y1], [x1, y1], [x1 - 2, y0], [x0 + 2, y0]], M); return [x0 + 2, x1 - 2]; }
    if (s === 'tiered' && h >= 10) {
      const ym = y0 + Math.round(h * 0.4);
      rect(g, x0, ym, x1, y1, M); rect(g, x0 + 3, y0, x1 - 3, ym, M); return [x0 + 3, x1 - 3];
    }
    rect(g, x0, y0, x1, y1, M); return [x0, x1];
  },
  fungus(c, s) {
    const { g, x0, x1, y0, y1, w, h, cx } = c;
    const flat = (x, y) => y <= y1;
    if (s === 'bulb') ellipse(g, cx, y1 - h * 0.45, w / 2, h * 0.55 + 1, M, flat);
    else if (s === 'gourd') { ellipse(g, cx, y1 - h * 0.3, w / 2, h * 0.32 + 1, M, flat); ellipse(g, cx, y0 + h * 0.4, w * 0.36, h * 0.4, M); }
    else { rect(g, x0 + 1, y0, x1 - 1, y1, M); ellipse(g, cx, y1, w / 2 + 1, Math.min(4, h * 0.3), M, flat); }
    return [x0, x1];
  },
  crystal(c, s) {
    const { g, x0, x1, y0, y1, h } = c;
    if (s === 'cluster' && h >= 10) {
      shard(g, x0 + 1, y1, 2, Math.round(h * 0.6), -3, M);
      shard(g, x1 - 1, y1, 2, Math.round(h * 0.5), 3, M);
    }
    if (s === 'shard') { poly(g, [[x0, y1], [x1, y1], [x1 - 3, y0], [x0 + 3, y0]], M); return [x0 + 3, x1 - 3]; }
    rect(g, x0, y0, x1, y1, M); return [x0, x1];
  },
  machine(c, s) {
    const { g, x0, x1, y0, y1, w, cx } = c;
    if (s === 'capsule' && c.h >= 10) { ellipse(g, cx, y0 + 4, w / 2, 4, M, (x, y) => y <= y0 + 4); rect(g, x0, y0 + 4, x1, y1, M); return [x0 + 2, x1 - 2]; }
    rect(g, x0, y0, x1, y1, M); return [x0, x1];
  },
  shell(c, s) {
    const { g, y0, y1, w, h, cx } = c;
    const flat = (x, y) => y <= y1;
    if (s === 'conch') {
      [[0.22, 1, 0.26], [0.55, 0.76, 0.24], [0.82, 0.52, 0.2]].forEach(([f, k, hh]) => ellipse(g, cx, y1 - h * f, (w / 2) * k, h * hh + 1, M, flat));
      [[0.55, 0.76, 0.24], [0.82, 0.52, 0.2]].forEach(([f, k, hh]) => ellipseRing(g, cx, y1 - h * f, (w / 2) * k, h * hh + 1, SH, (x, y) => y > y1 - h * f, 0.6, M));
    } else if (s === 'egg') ellipse(g, cx, y1 - h / 2 + 1, w / 2, h / 2 + 1, M, flat);
    else ellipse(g, cx, y1, w / 2, h, M, flat);
    return [cx - 2, cx + 2];
  },
};

// ---- 表面の模様（MAIN の上にだけ描く。横の影の面はそのまま） ----
export const TEXTURE = {
  stone({ g, x0, x1, y0, y1 }) {
    for (let y = y0 + 3, row = 0; y < y1; y += 4, row++) {
      line(g, x0 + 1, y, x1 - 1, y, SH, 1, M);
      for (let x = x0 + 2 + (row % 2) * 3; x < x1 - 1; x += 6) line(g, x, y + 1, x, Math.min(y + 3, y1 - 1), SH, 1, M);
    }
  },
  fungus({ g, x0, x1, y1, h }) {
    for (let x = x0 + 3; x < x1 - 2; x += 5) line(g, x, Math.round(y1 - h * 0.45), x, y1 - 1, SH, 1, M);
  },
  crystal({ g, x0, x1, y0, y1, w }) {
    const fw = Math.max(2, Math.round(w * 0.2));
    for (let y = y0; y <= y1; y++) {
      const a = g[y].indexOf(M);
      if (a >= 0 && a <= x0 + 3) for (let k = 0; k < fw; k++) if (g[y][a + k] === M) g[y][a + k] = LI;
    }
    const s = Math.round(w * 0.35);
    line(g, x0 + fw + 1, y1 - 1, x0 + fw + 1 + s, y1 - 1 - s, GL, 1, M);
    line(g, x0 + fw + 4, y1 - 1, x0 + fw + 4 + s, y1 - 1 - s, LI, 1, M);
  },
  machine({ g, x0, x1, y0, y1 }) {
    for (let x = x0 + 7; x < x1 - 3; x += 8) line(g, x, y0 + 1, x, y1 - 1, TRIM, 1, M);
    for (let y = y0 + 5; y < y1 - 1; y += 6) {
      line(g, x0 + 1, y, x1 - 1, y, TRIM, 1, M);
      for (let x = x0 + 2; x < x1 - 2; x += 8) if (get(g, x, y + 1) === M) put(g, x, y + 1, LI);
    }
  },
  // 殻：上から広がる放射のすじ（影の線＋左に光の線で、波うつ凸凹）・色のちがう波形のふち・つやの光（岩に見えないように）
  shell({ g, y0, y1, w, h, cx }) {
    const n = Math.max(1, Math.floor((w / 2 - 3) / 4)), top = y0 + Math.max(2, Math.round(h * 0.28));
    for (let k = -n; k <= n; k++) {
      const bx = Math.round(cx + k * 4.2), tx = Math.round(cx + k * 1.2);
      line(g, bx, y1 - 2, tx, top, SH, 1, M);
      line(g, bx - 1, y1 - 2, tx - 1, top + 1, LI, 1, M);
    }
    for (let x = 0; x < 64; x++) { // ふち：下の2行をアクセント色に、上の行は4つおきに欠けて波形
      for (const y of [y1, y1 - 1]) {
        const v = get(g, x, y);
        if ((v === M || v === LI || v === SH) && (y === y1 || x % 4 !== 1)) put(g, x, y, AC);
      }
    }
    const gx = Math.round(cx - w * 0.22), gy = Math.round(y0 + h * 0.3); // つや
    line(g, gx, gy + 2, gx + 2, gy, GL, 1, M);
    line(g, gx, gy + 2, gx + 2, gy, GL, 1, LI);
  },
};

// ---- 屋根：R = { g, r, x0, x1（屋根を置く幅）, y0（本体の上の行）, cx, w, H（高さ）, body }。いちばん上の y を返す ----
export const ROOF = {
  // 石
  gable({ g, x0, x1, y0, cx, H }) {
    poly(g, [[x0 - 2, y0], [x1 + 2, y0], [cx, y0 - H]], AC);
    shadeRoof(g, cx, y0 - H, y0);
    for (let y = y0 - H + 3; y < y0; y += 3) line(g, x0 - 2, y, x1 + 2, y, ROOF_D, 1, AC);
    rect(g, x0 - 2, y0, x1 + 2, y0, TRIM);
    return y0 - H;
  },
  dome({ g, x0, x1, y0, cx, H }) {
    const rx = (x1 - x0) / 2 + 1, hh = Math.max(3, H - 2);
    ellipse(g, cx, y0, rx, hh, AC, (x, y) => y <= y0);
    shadeRoof(g, cx + rx * 0.3, y0 - hh, y0);
    rect(g, x0 - 1, y0, x1 + 1, y0, TRIM);
    line(g, cx, y0 - hh - 2, cx, y0 - hh, TRIM);
    return y0 - hh - 2;
  },
  stepped({ g, x0, x1, y0, H }) {
    const tiers = H >= 6 ? 3 : 2, th = Math.max(2, Math.floor(H / tiers)), inset = Math.max(2, Math.round((x1 - x0) * 0.12));
    let top = y0;
    for (let k = 0; k < tiers; k++) {
      const a = x0 - 1 + k * inset, b = x1 + 1 - k * inset, yb = y0 - k * th, yt = yb - th + 1;
      if (b - a < 4) break;
      rect(g, a, yt, b, yb, AC); rect(g, b - 1, yt, b, yb, ROOF_D);
      top = yt;
    }
    rect(g, x0 - 1, y0, x1 + 1, y0, TRIM);
    return top;
  },
  // 菌類：本体から育ったかさ。下にひだ、光る斑点
  cap(R, over = 4) {
    const { g, r, x0, x1, y0, cx, H } = R, rx = (x1 - x0) / 2 + over;
    ellipse(g, cx, y0 + 1, rx, H, AC, (x, y) => y <= y0 + 1);
    shadeRoof(g, cx + rx * 0.4, y0 + 1 - H, y0 + 1);
    line(g, cx - rx + 2, y0 + 2, cx + rx - 2, y0 + 2, ROOF_D);
    glowSpots(g, r, 2 + Math.floor((x1 - x0) / 10), cx - rx + 2, cx + rx - 3, y0 + 2 - H, y0 - 1);
    return y0 + 1 - H;
  },
  twincap(R) {
    const { g, r, w, cx, H } = R;
    const h1 = Math.max(3, Math.round(H * 0.5)), sh = Math.max(1, Math.round(H * 0.2)), h2 = Math.max(2, H - h1 - sh);
    const top1 = ROOF.cap({ ...R, H: h1 });
    const sw = Math.max(1, Math.round(w * 0.1)), yb = top1 + 1;
    rect(g, cx - sw, yb - sh, cx + sw, yb, M);
    const rx2 = Math.max(3, w * 0.25 + 2), cy2 = yb - sh;
    ellipse(g, cx, cy2, rx2, h2, AC, (x, y) => y <= cy2);
    shadeRoof(g, cx + rx2 * 0.4, cy2 - h2, cy2);
    glowSpots(g, r, 1, cx - rx2 + 1, cx + rx2 - 3, cy2 - h2 + 1, cy2 - 1);
    return cy2 - h2;
  },
  shelf(R) {
    const { g, body } = R;
    const top = ROOF.cap(R, 2);
    for (const [side, f] of [[-1, 0.45], [1, 0.7]]) {
      // かさの下のひだ（y0+2）から4行以上はなす＝すき間が外へ抜ける
      const ym = Math.round(Math.max(body.y0 + 8, body.y0 + body.h * f)), ex = rowEdge(g, ym, side);
      if (ex < 0 || ym > body.y1 - 3) continue;
      ellipse(g, ex + side, ym, 4, 2.2, AC, (x, y) => y <= ym && (side < 0 ? x <= ex + 1 : x >= ex - 1));
      line(g, ex + side * 4, ym + 1, ex - side, ym + 1, ROOF_D);
    }
    return top;
  },
  // 結晶：とがった面。左の面は光、まん中に光の筋
  spike({ g, x0, x1, y0, cx, H }) {
    poly(g, [[x0, y0], [x1, y0], [cx, y0 - H]], M);
    recolor(g, M, LI, x0, y0 - H, Math.floor(cx - 0.5), y0 - 1);
    line(g, cx, y0 - H + 2, cx, y0 - 1, GL);
    return y0 - H;
  },
  crown({ g, x0, x1, y0, H }) {
    const k = x1 - x0 >= 16 ? 5 : 3, sw = (x1 - x0 + 1) / k;
    let top = y0;
    for (let i = 0; i < k; i++) {
      const a = Math.round(x0 + i * sw), b = Math.round(x0 + (i + 1) * sw) - 1, mid = (a + b) / 2;
      const t = 1 - Math.abs(i - (k - 1) / 2) / ((k - 1) / 2 + 1), ph = Math.max(3, Math.round(H * (0.45 + 0.55 * t)));
      poly(g, [[a, y0], [b, y0], [mid, y0 - ph]], M);
      recolor(g, M, LI, a, y0 - ph, Math.floor(mid - 0.5), y0 - 1);
      if (i === (k - 1) / 2) put(g, mid, y0 - ph + 2, GL);
      top = Math.min(top, y0 - ph);
    }
    return top;
  },
  facet({ g, x0, x1, y0, cx, w, H }) {
    const hh = Math.max(2, H - 2), ins = Math.round(w * 0.25);
    poly(g, [[x0, y0], [x1, y0], [x1 - ins, y0 - hh], [x0 + ins, y0 - hh]], M);
    line(g, x0, y0 - 1, x0 + ins, y0 - hh, LI, 2, M);
    ellipse(g, cx, y0 - hh - 1, 1.5, 1.5, GL);
    return y0 - hh - 2;
  },
  // 機械：平らな縁・機器の箱・アンテナの皿・排気の筒
  flat({ g, x0, x1, y0, w, H }) {
    rect(g, x0 - 1, y0 - 1, x1 + 1, y0, TRIM);
    const uh = Math.min(4, Math.max(2, H - 1)), uw = Math.max(4, Math.round(w * 0.25));
    rect(g, x0 + 2, y0 - 1 - uh, x0 + 2 + uw, y0 - 2, M);
    line(g, x0 + 3, y0 - uh, x0 + 1 + uw, y0 - uh, DARK);
    return y0 - 1 - uh;
  },
  dish(R) {
    const { g, x0, x1, y0, cx, w, H } = R;
    if (H < 6 || w < 14) return ROOF.flat(R);
    rect(g, x0 - 1, y0 - 1, x1 + 1, y0, TRIM);
    const mx = Math.round(cx + (R.leftOnly ? -0.2 : 0.2) * w), mt = y0 - H + 3;
    line(g, mx, y0 - 2, mx, mt, TRIM);
    ellipse(g, mx, mt - 1, 4, 2, AC, (x, y) => y >= mt - 1);
    put(g, mx, mt - 2, GL);
    return mt - 2;
  },
  vent({ g, x0, x1, y0, w, H, leftOnly }) {
    rect(g, x0 - 1, y0 - 1, x1 + 1, y0, TRIM);
    const n = leftOnly ? 1 : w >= 30 ? 3 : w >= 22 ? 2 : 1; // 筒どうしは 8 ピクセル以上はなす
    let top = y0 - 1;
    for (let i = 0; i < n; i++) {
      const sx = Math.round(leftOnly ? x0 + 3 : n === 1 ? (x0 + x1) / 2 - 1 : x0 + 3 + (i * (w - 9)) / (n - 1)), vh = Math.max(2, H - 1 - (i % 2) * 2);
      rect(g, sx, y0 - 1 - vh, sx + 2, y0 - 2, M);
      rect(g, sx - 1, y0 - 2 - vh, sx + 3, y0 - 1 - vh, TRIM);
      top = Math.min(top, y0 - 2 - vh);
    }
    return top;
  },
  // 殻：うずの先・扇のとさか・角
  spiral({ g, y0, w, cx, H }) {
    const rw = Math.max(3, w * 0.2), wh = Math.max(2, Math.round(H * 0.5)), cy = y0 + 1;
    ellipse(g, cx, cy, rw, wh, AC);
    ellipseRing(g, cx, cy, rw, wh, ROOF_D, (x, y) => x >= cx || y >= cy, 0.5, AC);
    poly(g, [[cx - 2, cy - wh + 1], [cx + 2, cy - wh + 1], [cx + 3, cy - H]], AC);
    return cy - H;
  },
  ridge({ g, y0, w, cx, H }) {
    const cy = y0 + 2, rx = Math.max(4, w * 0.32);
    ellipse(g, cx, cy, rx, H, AC, (x, y) => y <= cy);
    for (let k = -2; k <= 2; k++) line(g, cx, cy, cx + k * rx * 0.42, cy - H * 0.85, ROOF_D, 1, AC);
    return cy - H;
  },
  horns({ g, y0, y1, w, cx, H }) {
    let top = y0;
    for (const k of [-1, 0, 1]) {
      const bx = Math.round(cx + k * w * 0.22), sy = dropTo(g, bx, 0);
      if (sy >= y1 - 2) continue;
      const hh = Math.round(H * (k ? 0.6 : 1));
      poly(g, [[bx - 2, sy + 2], [bx + 2, sy + 2], [bx + k * 3, sy + 2 - hh]], AC);
      recolor(g, AC, ROOF_D, bx + 1, sy + 2 - hh, bx + 4, sy + 1);
      top = Math.min(top, sy + 2 - hh);
    }
    return top;
  },
};

// ---- とがり屋根（祈りの塔）：素材ごとに高くとがる。いちばん上の y を返す ----
export const SPIRE = {
  stone({ g, x0, x1, y0, cx, H }) {
    poly(g, [[x0 - 1, y0], [x1 + 1, y0], [cx, y0 - H + 2]], AC);
    shadeRoof(g, cx, y0 - H, y0);
    rect(g, x0 - 1, y0, x1 + 1, y0, TRIM);
    ellipse(g, cx, y0 - H + 1, 1.2, 1.2, GL);
    return y0 - H;
  },
  fungus({ g, r, x0, x1, y0, cx, H }) {
    const rx = (x1 - x0) / 2 + 3;
    ellipse(g, cx, y0 + 1, rx, H, AC, (x, y) => y <= y0 + 1);
    shadeRoof(g, cx + rx * 0.35, y0 + 1 - H, y0 + 1);
    for (const k of [-1, 1]) line(g, cx + k * rx * 0.5, y0, cx + k * rx * 0.12, y0 + 1 - H * 0.75, ROOF_D, 1, AC);
    line(g, cx - rx + 2, y0 + 2, cx + rx - 2, y0 + 2, ROOF_D);
    glowSpots(g, r, 3, cx - rx + 2, cx + rx - 3, y0 + 3 - H, y0 - 1);
    put(g, cx, y0 + 1 - H, GL);
    return y0 + 1 - H;
  },
  crystal({ g, x0, x1, y0, cx, H }) {
    for (const s of [-1, 1]) {
      const bx = s < 0 ? x0 : x1;
      poly(g, [[bx - 2, y0 + 1], [bx + 2, y0 + 1], [bx + s * 3, y0 + 1 - Math.round(H * 0.35)]], M);
    }
    poly(g, [[x0 - 1, y0], [x1 + 1, y0], [cx, y0 - H]], M);
    recolor(g, M, LI, 0, y0 - H, Math.floor(cx - 0.5), y0 - 1);
    line(g, cx, y0 - H + 2, cx, y0 - 1, GL);
    return y0 - H;
  },
  machine({ g, x0, x1, y0, cx, H }) {
    poly(g, [[x0 - 1, y0], [x1 + 1, y0], [cx + 2, y0 - 4], [cx - 2, y0 - 4]], M);
    poly(g, [[cx - 2, y0 - 4], [cx + 2, y0 - 4], [cx, y0 - H + 3]], TRIM);
    for (const f of [0.45, 0.75]) ellipse(g, cx, Math.round(y0 - H * f), 4, 1, AC);
    ellipse(g, cx, y0 - H + 1, 1.2, 1.2, GL);
    return y0 - H;
  },
  shell({ g, x0, x1, y0, cx, w, H }) {
    poly(g, [[x0 - 1, y0 + 1], [x1 + 1, y0 + 1], [cx, y0 - H + 2]], AC);
    for (let k = 1; k <= 4; k++) {
      const y = Math.round(y0 - (H * k) / 5), hw = (w / 2 + 1) * (1 - k / 5);
      line(g, cx - hw, y + 1, cx + hw, y - 1, ROOF_D, 1, AC);
    }
    ellipse(g, cx, y0 - H + 1, 1.2, 1.2, GL);
    return y0 - H;
  },
};

// ---- 結晶の見張りの塔の上：細くて高い破片（屋根の形の好みで、横の破片の数と形が変わる）。いちばん上の y を返す ----
// spike＝まん中の破片と小さな両わき／crown＝両わきも高い王冠／facet＝鉛筆の先のような六角の先
export function crystalTowerTop({ g, x0, x1, y0, cx, w, H }, style) {
  const hw = Math.max(3, Math.round(w * (style === 'facet' ? 0.42 : 0.3)));
  if (style !== 'facet') for (const s of [-1, 1]) {
    const bx = Math.round(cx + s * (w / 2 - 2)), sh = Math.round(H * (style === 'crown' ? 0.6 : 0.38));
    poly(g, [[bx - 2, y0], [bx + 2, y0], [bx + s * 2, y0 - sh]], M);
  }
  if (style === 'facet') poly(g, [[cx - hw, y0], [cx + hw, y0], [cx + hw, y0 - 2], [cx, y0 - H], [cx - hw, y0 - 2]], M);
  else poly(g, [[cx - hw, y0], [cx + hw, y0], [cx, y0 - H]], M);
  recolor(g, M, LI, 0, y0 - H, Math.floor(cx - 0.5), y0 - 1);
  line(g, cx, y0 - H + 2, cx, y0 - 1, GL);
  if (style === 'facet') line(g, cx - hw + 1, y0 - 2, cx + hw - 1, y0 - 2, SH, 1, M);
  return y0 - H;
}
