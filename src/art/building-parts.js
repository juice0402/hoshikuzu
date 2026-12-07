// 建物の部品：戸・窓・紋（モチーフ）・エネルギー装置・煙突・飾り・土台（水の上の柱・盛り土・浮く岩／浮力の装置）
import { ROLE } from './palette.js';
import { rect, ellipse, line, poly, put, get, stamp, fits, dropTo, recolor } from './raster.js';
import { B_ROLE, rowEdge } from './building-materials.js';

const { MAIN: M, SHADOW: SH, LIGHT: LI, ACCENT: AC, GLOW: GL, EYE } = ROLE;
const { WIN, DARK, TRIM, EARTH, EARTH_D, WATER, FOAM, ROOF_D, SMOKE } = B_ROLE;
const WALL = [M, SH, LI, TRIM, EARTH, EARTH_D]; // 戸や飾りを重ねてよい壁の色
const FACADE = [M, SH, LI, TRIM, GL]; // 窓を置いてよい壁の色（屋根や盛り土の上には置かない。結晶の光の筋の上はよい）

// 紋：7×7（祈りの塔の大きな紋）と 5×5（戸の上・旗などの小さな紋）。文明ごとに1つ
export const MOTIFS = ['star', 'eye', 'spiral', 'ring', 'leaf', 'wave', 'tri'];
const MOTIF7 = {
  star: ['...#...', '...#...', '..###..', '#######', '..###..', '...#...', '...#...'],
  eye: ['.......', '..###..', '.#...#.', '#..#..#', '.#...#.', '..###..', '.......'],
  spiral: ['.#####.', '#.....#', '#.###.#', '#.#.#.#', '#.#...#', '#..###.', '.#.....'],
  ring: ['..###..', '.#...#.', '#.....#', '#..#..#', '#.....#', '.#...#.', '..###..'],
  leaf: ['...#...', '..###..', '.#.#.#.', '.##.##.', '.#.#.#.', '..###..', '...#...'],
  wave: ['.......', '.##...#', '#..#.#.', '....#..', '.##...#', '#..#.#.', '....#..'],
  tri: ['...#...', '..#.#..', '..#.#..', '.#.#.#.', '.#...#.', '#######', '.......'],
};
const MOTIF5 = {
  star: ['..#..', '.###.', '#####', '.###.', '..#..'],
  eye: ['.###.', '#...#', '#.#.#', '#...#', '.###.'],
  spiral: ['#####', '....#', '###.#', '#...#', '#####'],
  ring: ['.###.', '#...#', '#...#', '#...#', '.###.'],
  leaf: ['...##', '..###', '.#.#.', '###..', '#....'],
  wave: ['.#...', '#.#.#', '...#.', '.#...', '#.#.#'],
  tri: ['..#..', '.#.#.', '.#.#.', '#...#', '#####'],
};
// 紋の札：DARK の板に GLOW の紋（big=7×7）。置ける所なら描いて true
export function emblem(g, cx, y, motif, big = false, allowed = WALL) {
  const n = big ? 7 : 5, x = Math.round(cx) - Math.floor(n / 2) - 1;
  if (!fits(g, x - 1, y - 1, x + n + 2, y + n + 2, allowed)) return false;
  rect(g, x - 1, y - 1, x + n + 2, y + n + 2, TRIM);
  rect(g, x, y, x + n + 1, y + n + 1, DARK);
  stamp(g, (big ? MOTIF7 : MOTIF5)[motif] ?? MOTIF5.star, x + 1, y + 1, GL);
  return true;
}

// ---- 戸：下の行 bottom・まん中 cx・幅 w・高さ h。外わく TRIM、中は DARK ----
function doorShape(g, cx, bottom, w, h, style, v) {
  const x0 = Math.round(cx - (w - 1) / 2), x1 = x0 + w - 1, top = bottom - h + 1, mid = (x0 + x1) / 2;
  if (style === 'round' || style === 'oval') {
    const ry = style === 'oval' ? h / 2 : Math.min(h / 2, w / 2 + 1);
    ellipse(g, mid, bottom - ry + 0.5, w / 2, ry, v, (x, y) => y <= bottom);
    rect(g, x0 + 1, Math.round(bottom - ry), x1 - 1, bottom, v);
  } else if (style === 'arch') {
    const rr = Math.max(1, Math.min(Math.floor(w / 2), h - 2));
    rect(g, x0, top + rr, x1, bottom, v);
    ellipse(g, mid, top + rr, w / 2, rr, v, (x, y) => y <= top + rr);
  } else if (style === 'pointed') {
    const rr = Math.max(1, Math.min(Math.ceil(w / 2), h - 2));
    rect(g, x0, top + rr, x1, bottom, v);
    poly(g, [[x0, top + rr], [x1, top + rr], [mid, top]], v);
  } else rect(g, x0, top, x1, bottom, v);
}
export function door(c, cx, w, h, opts = {}) {
  const { g, cu } = c, bottom = c.doorBottom ?? c.y1, style = cu.doorStyle;
  w = Math.max(3, Math.round(w)); h = Math.max(3, Math.round(h));
  doorShape(g, cx, bottom, w + 2, h + 1, style, TRIM);
  doorShape(g, cx, bottom, w, h, style, DARK);
  if (style === 'slide' && h >= 5) line(g, cx - (w - 1) / 2, bottom - h + 2, cx + (w - 1) / 2, bottom - h + 2, AC);
  if (opts.big) { line(g, cx, bottom - h + 2, cx, bottom, TRIM); line(g, cx - (w - 1) / 2, bottom - Math.round(h * 0.45), cx + (w - 1) / 2, bottom - Math.round(h * 0.45), TRIM); }
  return { x0: Math.round(cx - (w - 1) / 2) - 1, x1: Math.round(cx - (w - 1) / 2) + w, top: bottom - h };
}
// 文明の手のあるなしで戸の大きさを変える（手が退化＝低くて広い入口）
export function doorSize(c, w, h) {
  if (c.cu.hands) return [w, h];
  return [Math.min(Math.round(w * 1.7), c.w - 4), Math.max(3, Math.round(h * 0.6))];
}

// ---- 窓：左上 (x, y)・大きさ s。壁の内側に収まるときだけ描く ----
function windowBox(x, y, s, shape) {
  const h = shape === 'slit' ? s + 2 : shape === 'arch' ? s + 1 : s;
  const wx = shape === 'slit' ? x + Math.floor((s - 1) / 2) : x, ww = shape === 'slit' ? (s >= 4 ? 2 : 1) : s;
  return { h, wx, ww };
}
const canWindow = (g, x, y, s, shape) => { const { h, wx, ww } = windowBox(x, y, s, shape); return fits(g, wx - 1, y - 1, wx + ww, y + h, FACADE); };
export function windowAt(g, x, y, s, shape) {
  if (!canWindow(g, x, y, s, shape)) return false;
  const { h, wx, ww } = windowBox(x, y, s, shape);
  if (shape === 'round') ellipse(g, x + (s - 1) / 2, y + (s - 1) / 2, s / 2, s / 2, WIN);
  else if (shape === 'arch') { rect(g, x, y + 1, x + s - 1, y + s, WIN); rect(g, x + 1, y, x + s - 2, y, WIN); }
  else if (shape === 'diamond') { const m = (s - 1) / 2; poly(g, [[x + m, y], [x + s - 1, y + m], [x + m, y + s - 1], [x, y + m]], WIN); }
  else rect(g, wx, y, wx + ww - 1, y + h - 1, WIN);
  if (shape === 'square' && s >= 4) put(g, x, y, EYE);
  if (shape !== 'slit') line(g, x, y + h, x + s - 1, y + h, TRIM, 1, M);
  return true;
}
// 横に並べる：avoid=[x0,x1]（戸）をよけ、置ける所の中から左右に散らして n こまで。描けた数を返す
export function windowRow(c, y, s, n, avoid, xa = c.x0 + 1, xb = c.x1 - c.side) {
  const { g } = c, shape = c.cu.windowShape;
  const ok = [];
  for (let x = xa; x + s - 1 <= xb; x++) {
    if (avoid && x + s + 1 >= avoid[0] && x - 2 <= avoid[1]) continue;
    if (canWindow(g, x, y, s, shape)) ok.push(x);
  }
  if (!ok.length) return 0;
  // 戸の左と右に分け、それぞれの中ほどに近い所から（戸がなければ全体を n 等分）
  const groups = avoid ? [ok.filter((x) => x < avoid[0]), ok.filter((x) => x > avoid[1])].filter((a) => a.length) : [ok];
  const targets = [];
  if (groups.length === 2 && n >= 2) groups.forEach((a, i) => { const m = n === 2 ? 1 : i ? n - Math.ceil(n / 2) : Math.ceil(n / 2); for (let j = 0; j < m; j++) targets.push([a, a[0] + ((a[a.length - 1] - a[0]) * (j + 0.5)) / m]); });
  else { const a = groups.sort((p, q) => q.length - p.length)[0]; for (let j = 0; j < n; j++) targets.push([a, a[0] + ((a[a.length - 1] - a[0]) * (j + 0.5)) / n]); }
  const placed = [];
  for (const [a, t] of targets) {
    const x = [...a].sort((p, q) => Math.abs(p - t) - Math.abs(q - t)).find((x) => placed.every((px) => Math.abs(px - x) >= s + 2));
    if (x != null && windowAt(g, x, y, s, shape)) placed.push(x);
  }
  return placed.length;
}
// 見張りの部屋の窓の帯：壁を暗い帯にして、明るい窓を並べる（どの素材でも「上の窓」が見える）
export function lookoutBand(g, x0, x1, y0, y1) {
  const wall = (x, y) => FACADE.includes(get(g, x, y));
  const cells = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (wall(x, y) && wall(x - 1, y) && wall(x + 1, y)) cells.push([x, y]);
  for (const [x, y] of cells) put(g, x, y, DARK);
  let k = 0;
  for (let x = x0 + 1; x + 2 <= x1 - 1; x += 5) if (fits(g, x - 1, y0, x + 3, y1, [DARK])) { rect(g, x, y0 + 1, x + 2, y1 - 1, WIN); k++; }
  return k;
}

// ---- エネルギー装置（発電所の大きな装置）：中心 (cx, cy)・半径 rr。いちばん上の y を返す ----
export function energyDevice(g, cx, cy, rr, type) {
  if (type === 'prism') {
    poly(g, [[cx, cy - rr - 2], [cx + rr, cy], [cx, cy + rr], [cx - rr, cy]], GL);
    line(g, cx, cy - rr - 1, cx, cy + rr - 1, AC);
    line(g, cx - rr + 2, cy, cx - 1, cy - rr + 1, EYE);
    return cy - rr - 2;
  }
  if (type === 'coil') {
    rect(g, cx - 1, cy - rr + 3, cx + 1, cy + rr, TRIM);
    for (let y = cy + rr - 2; y > cy - rr + 3; y -= 3) ellipse(g, cx, y, rr * 0.6 + (y - cy) * 0.15, 1, AC);
    ellipse(g, cx, cy - rr + 2, 3, 3, GL);
    put(g, cx - 1, cy - rr + 1, EYE);
    return cy - rr - 1;
  }
  if (type === 'bulb') {
    ellipse(g, cx, cy + 1, rr, rr - 1, GL);
    poly(g, [[cx - rr * 0.6, cy - rr + 3], [cx + rr * 0.6, cy - rr + 3], [cx, cy - rr - 1]], GL);
    ellipse(g, cx, cy + rr - 1, rr * 0.7, 2, AC, (x, y) => y >= cy + rr - 1);
    put(g, cx - 2, cy - 2, EYE); put(g, cx - 3, cy - 1, EYE);
    return cy - rr - 1;
  }
  if (type === 'pearl') {
    ellipse(g, cx, cy - 1, rr + 1, rr - 1, AC, (x, y) => y <= cy - 1);
    for (let k = -2; k <= 2; k++) line(g, cx, cy - 1, cx + k * rr * 0.4, cy - rr + 1, ROOF_D, 1, AC);
    ellipse(g, cx, cy + 1, rr - 2, rr - 2, GL);
    ellipse(g, cx, cy + rr - 2, rr + 1, 2.5, AC, (x, y) => y >= cy + rr - 2);
    put(g, cx - 2, cy - 1, EYE);
    return cy - rr;
  }
  ellipse(g, cx, cy, rr + 1, rr + 1, AC);
  ellipse(g, cx, cy, rr - 1, rr - 1, GL);
  put(g, cx - Math.round(rr / 2), cy - Math.round(rr / 2), EYE); put(g, cx - Math.round(rr / 2) + 1, cy - Math.round(rr / 2), EYE);
  return cy - rr - 1;
}

// ---- 煙突と煙（工房）：煙突の下は屋根か本体まで伸ばす＝浮かない ----
// まわり3ピクセルに、煙突の根元より高い物がない所をえらぶ（屋根の機器とくっついて穴を作らない）
export function chimney(g, pref, top, bodyTop, xa, xb) {
  const clear = (x) => {
    const base = Math.min(dropTo(g, x, top - 6), dropTo(g, x + 3, top - 6));
    for (let yy = top - 6; yy < base; yy++) for (let xx = x - 3; xx <= x + 6; xx++) if (get(g, xx, yy)) return false;
    return true;
  };
  const cands = [pref];
  for (let d = 2; d < 40; d += 2) cands.push(pref - d, pref + d);
  const x = cands.find((v) => v >= xa && v <= xb && clear(v)) ?? pref;
  const base = Math.max(dropTo(g, x, top), dropTo(g, x + 3, top));
  rect(g, x, top, x + 3, Math.min(base + 1, bodyTop + 2), TRIM);
  rect(g, x - 1, top, x + 4, top, ROOF_D);
  ellipse(g, x + 2, top - 2, 2.2, 1.8, SMOKE);
  ellipse(g, x + 4, top - 5, 1.8, 1.5, SMOKE);
  return top - 6;
}

// ---- 飾り（文明ごとに 2 種をえらび、その中から建物ごとに出す＝統一感） ----
export function decorate(c, item, info) {
  const { g, r, cu, x0, x1, y0, y1, side } = c;
  if (item === 'emblem') return emblem(g, info.doorCx, info.doorTop - 8, cu.motif, false) || emblem(g, (x0 + x1) / 2, y0 + 2, cu.motif, false);
  if (item === 'banner') {
    const x = x0 + 2, bh = Math.min(8, c.h - 4);
    if (bh < 4 || !fits(g, x, y0 + 1, x + 2, y0 + bh, FACADE) || (info.door && x + 2 >= info.door.x0)) return false;
    rect(g, x, y0 + 1, x + 2, y0 + bh - 1, AC); put(g, x, y0 + bh, AC); put(g, x + 2, y0 + bh, AC); put(g, x + 1, y0 + 3, GL);
    return true;
  }
  if (item === 'lamp' && info.door) {
    const x = info.door.x1 + 2, y = info.door.top;
    if (!fits(g, x, y, x + 2, y + 4, WALL)) return false;
    rect(g, x, y, x + 1, y, TRIM); rect(g, x, y + 1, x + 1, y + 2, GL); return true;
  }
  if (item === 'pillars') { for (const x of [x0 + 1, x1 - side - 1]) line(g, x, y0 + 1, x, y1, TRIM, 1, M); return true; }
  if (item === 'spots') { for (let i = 0; i < 5; i++) { const x = r.int(x0 + 2, x1 - 3), y = r.int(y0 + 2, y1 - 2); if (get(g, x, y) === M && get(g, x + 1, y) === M) rect(g, x, y, x + 1, y, GL); } return true; }
  if (item === 'glowcap') {
    const ex = rowEdge(g, y1 - 2, 1);
    if (ex < 0 || ex + 5 > 62) return false;
    rect(g, ex, y1 - 3, ex + 1, y1, LI);
    ellipse(g, ex + 2, y1 - 4, 2.5, 1.6, GL, (x, y) => y <= y1 - 4);
    return true;
  }
  if (item === 'vines') { for (const x of [x0 + 2, x1 - side - 3]) for (let y = y0 + 1; y < y0 + c.h * 0.6; y++) if (get(g, x + Math.round(Math.sin(y / 2)), y) === M) put(g, x + Math.round(Math.sin(y / 2)), y, ROOF_D); return true; }
  if (item === 'shards') {
    for (const [bx, t, hh] of [[x0, -2, 6], [x1, 2, 5]]) poly(g, [[bx - 1, y1], [bx + 1, y1], [bx + 1 + t, y1 - hh + 2], [bx + t, y1 - hh], [bx - 1 + t, y1 - hh + 2]], M);
    return true;
  }
  if (item === 'glowline') { line(g, x0 + 1, y0 + Math.round(c.h * 0.35), x1 - 1, y0 + Math.round(c.h * 0.35), GL, 1, M); return true; }
  if (item === 'antenna') {
    // まわり3ピクセルに何もない所にだけ立てる（皿や輪とくっついて穴を作らない）
    const clear = (x, s) => { for (let yy = s - 9; yy < s; yy++) for (let xx = x - 3; xx <= x + 3; xx++) if (get(g, xx, yy)) return false; return true; };
    for (const x of [x0 + 3, x1 - side - 2, x0 + 1, x1 - 1].map(Math.round)) {
      const s = dropTo(g, x, 0);
      if (s - 9 < 2 || s > y0 + 2 || !clear(x, s)) continue;
      line(g, x, s - 1, x, s - 6, TRIM); put(g, x, s - 7, GL); return true;
    }
    return false;
  }
  if (item === 'pipe') { line(g, x1 - side - 2, y0 + 1, x1 - side - 2, y1 - 1, TRIM, 2, M); return true; }
  if (item === 'vent') {
    const x = x0 + 3, y = y0 + 2;
    if (!fits(g, x - 1, y - 1, x + 6, y + 3, FACADE)) return false;
    rect(g, x, y, x + 5, y + 2, DARK); for (let k = x + 1; k <= x + 4; k += 2) line(g, k, y, k, y + 2, TRIM); return true;
  }
  if (item === 'spikes') {
    for (const f of [0.25, 0.75]) {
      const x = Math.round(x0 + (x1 - x0) * f), s = dropTo(g, x, 0);
      if (s >= y1 - 3) continue;
      poly(g, [[x - 1, s + 1], [x + 1, s + 1], [x + (f < 0.5 ? -2 : 2), s - 2]], AC);
    }
    return true;
  }
  if (item === 'pearl') {
    const x = info.doorCx, y = info.doorTop - 4;
    if (!fits(g, x - 2, y - 2, x + 2, y + 2, FACADE)) return false;
    ellipse(g, x, y, 1.5, 1.5, GL); put(g, x - 1, y - 1, EYE); return true;
  }
  if (item === 'ridges') { for (const k of [-0.5, 0.5]) line(g, (x0 + x1) / 2 + k * c.w * 0.6, y1 - 1, (x0 + x1) / 2 + k * c.w * 0.3, y0 + c.h * 0.45, LI, 1, M); return true; }
  return false;
}

// ---- 土台 ----
// 後ろ（本体より先に描く）：水の上の柱と床／浮く岩／浮力の装置
export function foundationBack(c) {
  const { g, dna, cu, x0, x1, y1, cx, w } = c;
  if (dna.foundation === 'underwater') {
    const hw = Math.max(w / 2 + 2, 10), dx0 = Math.round(cx - hw), dx1 = Math.round(cx + hw);
    rect(g, dx0, y1 + 1, dx1, y1 + 2, TRIM);
    const n = Math.max(2, Math.floor((dx1 - dx0 - 2) / 12) + 1);
    c.stilts = [];
    for (let i = 0; i < n; i++) {
      const sx = Math.round(dx0 + 1 + (i * (dx1 - dx0 - 3)) / (n - 1));
      rect(g, sx, y1 + 3, sx + 1, 62, TRIM);
      c.stilts.push(sx);
    }
  } else if (dna.foundation === 'floating') {
    if (cu.floatStyle === 'device') {
      rect(g, x0 - 1, y1 + 1, x1 + 1, y1 + 2, TRIM);
      poly(g, [[cx - 7, y1 + 3], [cx + 7, y1 + 3], [cx + 4, y1 + 6], [cx - 4, y1 + 6]], TRIM);
      ellipse(g, cx, y1 + 9, 3.5, 3, GL); put(g, cx - 1, y1 + 8, EYE);
      rect(g, cx - 1, y1 + 12, cx + 1, y1 + 13, GL); put(g, cx, y1 + 14, GL);
      if (w >= 24) for (const tx of [x0 + 2, x1 - 4]) { rect(g, tx, y1 + 3, tx + 2, y1 + 4, TRIM); put(g, tx + 1, y1 + 5, GL); }
    } else {
      const rh = Math.min(13, 60 - y1);
      poly(g, [[x0 - 2, y1 + 1], [x1 + 2, y1 + 1], [x1 - w * 0.2, y1 + rh * 0.55], [cx + w * 0.1, y1 + rh], [cx - w * 0.15, y1 + rh * 0.8], [x0 + w * 0.15, y1 + rh * 0.45]], EARTH);
      recolor(g, EARTH, EARTH_D, Math.round(cx + w * 0.12), y1 + 2, 63, 63);
      rect(g, x0 - 2, y1 + 1, x1 + 2, y1 + 1, EARTH_D);
      put(g, cx - 3, y1 + 4, GL); put(g, cx + 2, y1 + 6, GL);
    }
  }
}
// 前（本体のあと）：盛り土（地下）。戸は盛り土の上に描く
export function mound(c) {
  const { g, r, cx, w, h } = c;
  const mh = Math.max(8, Math.min(14, Math.round(h * 0.45))), rx = Math.min(w / 2 + 7, 30);
  ellipse(g, cx, 64, rx, mh + 2, EARTH, (x, y) => y <= 62);
  recolor(g, EARTH, EARTH_D, Math.round(cx + rx * 0.45), 62 - mh - 2, 63, 62);
  for (let i = 0; i < 4; i++) { const x = r.int(Math.round(cx - rx + 4), Math.round(cx + rx - 4)), y = r.int(62 - mh + 3, 61); if (get(g, x, y) === EARTH) put(g, x, y, EARTH_D); }
}
// 前：柱のまわりの水の輪（柱どうしの間は下が空いている＝穴にならない）
export function ripples(c) {
  const { g } = c, wl = 56;
  for (const sx of c.stilts ?? []) {
    recolor(g, TRIM, WATER, sx, wl, sx + 1, 62);
    rect(g, sx - 2, wl, sx + 3, wl, WATER); put(g, sx - 2, wl, FOAM);
    rect(g, sx - 1, wl + 3, sx + 2, wl + 3, WATER);
  }
}
