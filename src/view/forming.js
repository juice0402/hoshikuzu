// 生まれかけの星のスパイスの動き（見た目だけ・しくみは変えない）。押した時刻からの ms で描く
// ages：{ comet: [{ age, n }], impact: [{ age, n, moon }], ... }。連打した分だけ同時に飛ぶ（n ごとに来る向きを少しずらす）
// ドット絵の層 drawSpiceFx（窓の中の低い解像度に直接）と、なめらかな光 drawSpiceGlow（'lighter' で足す）
// 彗星は右上から・小さな星は左上から（光は左上）。火山は惑星の上がわのふちから煙と火。大きさは惑星の半径 R に合わせる
import { glowAt } from './room.js';
import { drawBall } from './planet.js';

const FROM = { comet: [0.74, -0.67], impact: [-0.8, -0.6] }; // 来る向き（単位ベクトル）
const FLY = { comet: 900, impact: 1000 }; // 当たるまで
const VENTS = [-2.35, -1.75, -1.05]; // 火山の場所（惑星のまんなかからの角度・上がわ）

const put = (b, x, y, c, a, addMode) => {
  x = Math.round(x); y = Math.round(y);
  if (x < 0 || y < 0 || x >= b.W || y >= b.H || a <= 0) return;
  const o = (y * b.W + x) * 4, d = b.d;
  if (addMode) { d[o] = Math.min(255, d[o] + c[0] * a); d[o + 1] = Math.min(255, d[o + 1] + c[1] * a); d[o + 2] = Math.min(255, d[o + 2] + c[2] * a); }
  else { d[o] += (c[0] - d[o]) * a; d[o + 1] += (c[1] - d[o + 1]) * a; d[o + 2] += (c[2] - d[o + 2]) * a; }
};
const add = (b, x, y, c, a) => put(b, x, y, c, a, true);
const blend = (b, x, y, c, a) => put(b, x, y, c, a, false);
const blob = (b, x, y, c, a, s = 2) => { for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) blend(b, x + i, y + j, c, a); };
// 飛んでくる物の場所（だんだん速く）と、当たる所（惑星のふち）。n で来る向きを±25度くらいずらす
function flight(kind, cx, cy, R, age, n = 0) {
  const a0 = Math.atan2(FROM[kind][1], FROM[kind][0]) + (n ? (h(n, 9) - 0.5) * 0.9 : 0), fx = Math.cos(a0), fy = Math.sin(a0), k = Math.min(1, age / FLY[kind]);
  const sx = cx + fx * R * 2.4, sy = cy + fy * R * 2.4, hx = cx + fx * R * 0.93, hy = cy + fy * R * 0.93;
  return { x: sx + (hx - sx) * k * k, y: sy + (hy - sy) * k * k, hx, hy, fx, fy, k };
}
// 小さな決まった乱れ（同じ i なら同じ）
const h = (i, j = 0) => { const v = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453; return v - Math.floor(v); };

export function drawSpiceFx(b, cx, cy, R, ages, L) {
  if (!ages) return;
  const inside = (x, y) => (x - cx) ** 2 + (y - cy) ** 2 < (R - 0.5) ** 2;
  for (const { age: c, n } of ages.comet || []) {
    if (c >= 1800) continue;
    const f = flight('comet', cx, cy, R, c, n);
    if (c < FLY.comet) { // 光る頭と、来た向きへひろがりながらのびる尾
      const n = Math.round(R * 0.7);
      for (let i = 0; i < n; i++) {
        const t = i / n, a = (1 - t) * 0.95, spread = t * R * 0.08;
        for (const s of [-1, 0, 1]) {
          if (s && t < 0.15) continue;
          const px = f.x + f.fx * i + -f.fy * s * spread * (0.6 + h(i, s + 2) * 0.8), py = f.y + f.fy * i + f.fx * s * spread * (0.6 + h(i, s + 2) * 0.8);
          add(b, px, py, t < 0.12 ? [255, 255, 255] : [140, 205, 255], a * (s ? 0.5 : 1));
        }
      }
      for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) add(b, f.x + x, f.y + y, [255, 255, 255], x || y ? 0.6 : 1);
    } else { // 当たった所から、湯気と水の粒がひろがる
      const k = (c - FLY.comet) / 900;
      for (let i = 0; i < 30; i++) {
        const a = (i / 30) * Math.PI * 2, r = 1 + k * R * (0.18 + h(i) * 0.3);
        const x = f.hx + Math.cos(a) * r, y = f.hy + Math.sin(a) * r * 0.85;
        blob(b, x, y, i % 3 ? [230, 238, 250] : [140, 200, 255], (1 - k) * 0.85, inside(x, y) ? 2 : 1);
      }
    }
  }
  for (const { age: m, n } of ages.impact || []) {
    if (m >= 3400) continue;
    const f = flight('impact', cx, cy, R, m, n);
    if (m < FLY.impact) { // 小さな岩の星と、熱くなった尾
      const n = Math.round(R * 0.5);
      for (let i = 1; i < n; i++) {
        const t = i / n, col = t < 0.3 ? [255, 236, 150] : t < 0.6 ? [255, 150, 60] : [200, 70, 40];
        blob(b, f.x + f.fx * i * 1.2, f.y + f.fy * i * 1.2, col, (1 - t) * 0.9, t < 0.5 ? 2 : 1);
      }
      drawBall(b, f.x, f.y, Math.max(2, Math.round(R * 0.16)), L, [156, 144, 134]);
    } else { // はじけた光・地面を走る波・とびちるかけら（まわりこんで空へ）
      const k = (m - FLY.impact) / 2400;
      if (k < 0.25) {
        const fr = R * 0.32 * (1 + k * 3), fa = 1 - k * 4;
        for (let y = -fr; y <= fr; y++) for (let x = -fr; x <= fr; x++) { const dd = Math.hypot(x, y) / fr; if (dd <= 1) blend(b, f.hx + x, f.hy + y, [255, 250, 232], fa * (1 - dd * 0.7)); }
      }
      if (k < 0.7) { // 波の輪（星の面の上だけ）
        const rr = R * (0.15 + k * 1.1), a = (1 - k / 0.7) * 0.85;
        for (let i = 0; i < 90; i++) { const th = (i / 90) * Math.PI * 2, x = f.hx + Math.cos(th) * rr, y = f.hy + Math.sin(th) * rr; if (inside(x, y)) blend(b, x, y, [255, 180, 80], a); }
      }
      for (let i = 0; i < 36; i++) {
        const a = Math.atan2(f.fy, f.fx) + (h(i) - 0.5) * 2.8, sp = R * (0.2 + h(i, 1) * 0.9), r = sp * (1 - (1 - Math.min(1, k * 1.3)) ** 2);
        const swirl = k * (h(i, 2) - 0.3) * 1.6; // まわりこむ
        const x = f.hx + Math.cos(a + swirl) * r, y = f.hy + Math.sin(a + swirl) * r;
        blob(b, x, y, h(i, 3) < 0.45 ? [255, 168, 80] : [176, 164, 152], Math.max(0, 1 - k) * 0.95, h(i, 4) < 0.5 ? 2 : 1);
      }
    }
  }
  for (const { age: v, n } of ages.volcano || []) { // 上がわのふちから、火の粉と煙がのぼる（2回めからは少しずれた所から）
    if (v >= 3200) continue;
    const shift = n ? (h(n, 7) - 0.5) * 0.7 : 0;
    const fade = v < 300 ? v / 300 : v > 2400 ? (3200 - v) / 800 : 1, top = R * 0.62;
    VENTS.forEach((a0, j) => {
      const ang = a0 + shift, vx = cx + Math.cos(ang) * (R - 1), vy = cy + Math.sin(ang) * (R - 1);
      for (let i = 0; i < 20; i++) {
        const ph = (v / 1300 + i / 20 + j * 0.31) % 1, up = ph * top, side = Math.sin(ph * 5 + i + j) * ph * R * 0.12;
        const smoke = ph > 0.2, a = fade * (smoke ? (1 - ph) * 0.9 : 1);
        const col = smoke ? [150 + (i % 4) * 10, 138 + (i % 4) * 8, 132] : [255, 176 + (i % 4) * 16, 70];
        blob(b, vx + side, vy - up, col, a, smoke ? (ph > 0.5 ? 4 : 3) : 2);
      }
      for (let i = 0; i < 6; i++) { // 火の粉：高くとんで落ちる
        const ph = (v / 900 + i / 6 + j * 0.2) % 1, sx = (h(i, j) - 0.5) * R * 0.3 * ph, sy = -R * 0.5 * Math.sin(ph * Math.PI);
        blend(b, vx + sx, vy + sy, [255, 210, 110], fade * (1 - ph * 0.6));
      }
      blob(b, vx - 1, vy - 1, [255, 226, 130], fade, 3);
    });
  }
}

export function drawSpiceGlow(ctx, cx, cy, R, ages) {
  if (!ages) return;
  for (const { age: c, n } of ages.comet || []) {
    if (c >= 1800) continue;
    const f = flight('comet', cx, cy, R, c, n);
    if (c < FLY.comet) { glowAt(ctx, f.x + 0.5, f.y + 0.5, R * 0.16, R * 0.16, '190,225,255', 0.9); glowAt(ctx, f.x + f.fx * R * 0.3, f.y + f.fy * R * 0.3, R * 0.18, R * 0.18, '150,200,255', 0.35); }
    else { const k = (c - FLY.comet) / 900; glowAt(ctx, f.hx, f.hy, R * (0.2 + k * 0.5), R * (0.2 + k * 0.5), '220,238,255', 0.7 * (1 - k)); }
  }
  for (const { age: m, n } of ages.impact || []) {
    if (m >= 3400) continue;
    const f = flight('impact', cx, cy, R, m, n);
    if (m < FLY.impact) glowAt(ctx, f.x + 0.5, f.y + 0.5, R * 0.2, R * 0.2, '255,170,90', 0.75);
    else {
      const k = (m - FLY.impact) / 2400, r = R * (0.8 + k * 2.6);
      glowAt(ctx, f.hx, f.hy, r, r, '255,244,220', Math.max(0, 1 - k * 2)); // はじける光
      glowAt(ctx, f.hx, f.hy, R * 0.55, R * 0.55, '255,120,50', Math.max(0, 0.75 * (1 - k))); // とけた地面
    }
  }
  for (const { age: v, n } of ages.volcano || []) {
    if (v >= 3200) continue;
    const fade = v < 300 ? v / 300 : v > 2400 ? (3200 - v) / 800 : 1, shift = n ? (h(n, 7) - 0.5) * 0.7 : 0;
    VENTS.forEach((a0, j) => glowAt(ctx, cx + Math.cos(a0 + shift) * (R - 1), cy + Math.sin(a0 + shift) * (R - 1), R * 0.14, R * 0.14, '255,140,60', fade * (0.6 + 0.25 * Math.sin(v / 120 + j))));
  }
  const t = (ages.tilt || []).reduce((a, x) => Math.min(a, x.age), Infinity);
  if (t < 2000) glowAt(ctx, cx, cy, R * 1.5, R * 1.5, '170,200,255', 0.22 * (1 - t / 2000)); // 回るあいだのうすい光
}
