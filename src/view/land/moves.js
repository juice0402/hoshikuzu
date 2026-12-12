// 生き物の いろいろな動き（12/12 しょーくん「生物がいろんな動作やアクションをするようになってほしい」・見た目だけ・しくみは変えない）
//   体型ごとの得意技・天気や空への反応・生き物どうし。えらぶのは critters.js（このファイルは 絵の形と小さな粒と えらび方の表）
//   絵は右向き（flip で左）。どの形も もとの絵（sized のあと）から作って、呼ぶ側の memo にとっておく
import { bowImg, squashImg } from './acts.js';

const hash = (x, y) => { const h = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return h - Math.floor(h); };
const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

// 絵のある所（列ごとのいちばん上・左右上下のはし）
const colMemo = new WeakMap();
export function inkCols(img) {
  let k = colMemo.get(img);
  if (k) return k;
  const px = img.pixels, n = px.length, top = new Int16Array(n).fill(-1);
  let l = n, r = -1, t = n, b = -1;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (px[y][x]) { if (top[x] < 0) top[x] = y; if (x < l) l = x; if (x > r) r = x; if (t === n) t = y; b = y; }
  k = { top, l, r, t, b, n };
  colMemo.set(img, k);
  return k;
}

// ---- 体の形を変える（整数ピクセル）----
// 頭を上げる（見上げる・ほえる）：前の半分の上の方を k ドット上へ（あいた所は首がのびる）
export function liftImg(img, k) {
  const { l, r, t, b, n } = inkCols(img);
  if (b < 0 || t - k < 0) return img;
  const old = img.pixels, px = old.map((row) => row.slice()), x0 = Math.round(l + (r - l) * 0.5), cut = t + Math.round((b - t) * 0.55);
  for (let x = x0; x <= r; x++) {
    for (let y = t - k; y <= cut; y++) px[y][x] = 0;
    for (let y = t; y <= cut; y++) if (old[y][x]) px[y - k][x] = old[y][x];
    for (let y = cut - k + 1; y <= cut; y++) if (!px[y][x] && old[cut][x]) px[y][x] = old[cut][x]; // 首
  }
  return { pixels: px, palette: img.palette };
}
// うしろの半分の上の方を k ドット下へ（のび：おしりを下げる）
export function bowBackImg(img, k) {
  const { l, r, t, b, n } = inkCols(img);
  if (b < 0) return img;
  const old = img.pixels, px = old.map((row) => row.slice()), x1 = Math.round(l + (r - l) * 0.5), cut = t + Math.round((b - t) * 0.55);
  for (let x = l; x < x1; x++) for (let y = t; y <= Math.min(b, cut + k); y++) { const s = y - k; let v = s >= t && s <= cut ? old[s][x] : 0; if (!v && y > cut) v = old[y][x]; px[y][x] = v; }
  return { pixels: px, palette: img.palette };
}
// 口をあける（ほえる）：前のはしの 頭の まんなかの行に すきま
export function mouthImg(img) {
  const { top, r, b, n } = inkCols(img);
  if (r < 2 || top[r] < 0) return img;
  const px = img.pixels.map((row) => row.slice());
  let hb = top[r]; while (hb + 1 <= b && px[hb + 1][r]) hb++;
  const y = Math.round((top[r] + hb) / 2);
  if (hb - top[r] < 2) return img;
  const w = Math.max(2, Math.min(4, Math.round((hb - top[r]) * 0.8)));
  for (let x = r - w + 1; x <= r; x++) { px[y][x] = 0; if (x >= r - 1 && y + 1 < hb) px[y + 1][x] = 0; } // 口の中は すきま（2行・前の2列）
  return { pixels: px, palette: img.palette };
}
// しっぽをふる：うしろのはし（左 1/4）の上の方を d ドット上下
export function wagImg(img, d) {
  const { l, r, t, b } = inkCols(img);
  if (b < 0 || !d) return img;
  const old = img.pixels, px = old.map((row) => row.slice()), x1 = l + Math.max(1, Math.round((r - l) * 0.22)), mid = t + Math.round((b - t) * 0.6);
  for (let x = l; x <= x1; x++) {
    for (let y = t; y <= mid; y++) px[y][x] = 0;
    for (let y = t; y <= mid; y++) { const v = old[y][x], yy = y + d; if (v && yy >= 0 && yy <= mid) px[yy][x] = v; }
  }
  return { pixels: px, palette: img.palette };
}
// 90度ずつ回す（ころころ転がる）：絵のある所のまんなかで回して、足もとの行にそろえる
export function rollImg(img, q) {
  q = ((q % 4) + 4) % 4;
  if (!q) return img;
  const { l, r, t, b, n } = inkCols(img);
  if (b < 0) return img;
  const w = r - l + 1, h = b - t + 1, old = img.pixels, px = Array.from({ length: n }, () => new Array(n).fill(0));
  const W2 = q % 2 ? h : w, H2 = q % 2 ? w : h, ox = Math.round((l + r) / 2 - (W2 - 1) / 2), oy = b - H2 + 1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = old[t + y][l + x]; if (!v) continue;
    const [X, Y] = q === 1 ? [h - 1 - y, x] : q === 2 ? [w - 1 - x, h - 1 - y] : [y, w - 1 - x];
    const xx = ox + X, yy = oy + Y;
    if (xx >= 0 && yy >= 0 && xx < n && yy < n) px[yy][xx] = v;
  }
  return { pixels: px, palette: img.palette };
}
// さかさま（コウモリのぶら下がり）
export const flipVImg = (img) => ({ pixels: img.pixels.slice().reverse(), palette: img.palette });
// とぐろ：体の色で 重なった輪（下が大きく・上が小さく）をえがき、てっぺんに頭（もとの絵の前の 1/4）をのせる。光は左上
//   役わりの色（palette.js の ROLE：1 りんかく・2 かげ・3 体・4 明るい）で ぬるので、その子の色のまま
export function coilImg(img) {
  const { l, r, t, b, n } = inkCols(img);
  if (b < 0) return img;
  const old = img.pixels, px = Array.from({ length: n }, () => new Array(n).fill(0)), w = r - l + 1, h = b - t + 1;
  const cx = Math.round((l + r) / 2), R0 = Math.max(3, Math.round(Math.min(w * 0.32, h * 0.9))), th = Math.max(2, Math.round(h * 0.2)); // 輪の半分のはば・半分の厚み（低く広く）
  const ring = (cy, R, H) => { for (let y = -H; y <= H; y++) for (let x = -R; x <= R; x++) { const e = (x / (R + 0.5)) ** 2 + (y / (H + 0.5)) ** 2; if (e > 1) continue; const X = cx + x, Y = cy + y; if (X < 0 || Y < 0 || X >= n || Y >= n) continue; px[Y][X] = e > 0.62 ? 1 : x < -R * 0.3 && y < 0 ? 4 : x > R * 0.35 || y > H * 0.4 ? 2 : 3; } };
  ring(b - th, R0, th); // 下の輪
  ring(b - th * 2 - 1, Math.max(2, Math.round(R0 * 0.72)), Math.max(1, th - 1)); // 上の輪
  // 頭：もとの絵の前の 1/4 を、上の輪の上へ
  const hw = Math.max(2, Math.round(w * 0.22)), hx0 = r - hw + 1, top2 = b - th * 3 - 1;
  let ht = n, hb = -1; for (let y = t; y <= b; y++) for (let x = hx0; x <= r; x++) if (old[y][x]) { ht = Math.min(ht, y); hb = Math.max(hb, y); }
  if (hb >= 0) hb = Math.min(hb, ht + Math.max(2, Math.round((hb - ht) * 0.6))); // 頭だけ（首は入れない）
  if (hb >= 0) { const dy = top2 - hb + 1, dx = cx - Math.round((hx0 + r) / 2) + Math.round(R0 * 0.4); for (let y = ht; y <= hb; y++) for (let x = hx0; x <= r; x++) { const v = old[y][x], X = x + dx, Y = y + dy; if (v && X >= 0 && Y >= 0 && X < n && Y < n) px[Y][X] = v; } }
  return { pixels: px, palette: img.palette };
}
// ふるえて うずくまる（雨やどり）・羽づくろい（頭を下げる）は acts.js の squashImg・bowImg
export { bowImg, squashImg };

// ---- 小さな粒（画面の座標・ドット）----
const put = (b, x, y, c, a = 1) => { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= b.W || y >= b.H || a <= 0) return; const o = (y * b.W + x) * 4; a = Math.min(1, a); for (let q = 0; q < 3; q++) b.d[o + q] += (c[q] - b.d[o + q]) * a; };
const litC = (c, L) => c.map((v, q) => Math.min(255, v * (L.amb[q] + L.key[q] * 0.8)));
// 舌（ヘビのちろちろ・カエルの舌）：x から dir の向きに len ドット（先は2つに）
export function tongueAt(b, x, y, len, dir, L, fork = false) {
  const c = litC([214, 84, 110], L);
  for (let k = 0; k < len; k++) put(b, x + dir * k, y, c);
  if (fork && len >= 2) { put(b, x + dir * len, y - 1, c, 0.9); put(b, x + dir * len, y + 1, c, 0.9); }
}
// 虫（カエルのえもの）：小さな黒い点と、はばたく羽
export function bugAt(b, x, y, t, L) {
  put(b, x, y, litC([40, 36, 30], L)); if (Math.floor(t * 14) % 2) put(b, x, y - 1, litC([220, 226, 236], L), 0.8);
}
// ほえる声：前へ広がる3つの弧（うすい）
export function roarAt(b, x, y, dir, age, m, L) {
  const c = litC([250, 246, 232], L);
  for (let k = 0; k < 3; k++) {
    const ph = (age * 1.3 + k / 3) % 1, r = 3 + ph * m * 0.85, a = 0.95 * (1 - ph * 0.8), n = Math.max(5, Math.round(r * 1.3)); // 前へ ひろがる「）」の弧
    for (let s = 0; s <= n; s++) { const th = (s / n - 0.5) * 1.3; put(b, x + dir * Math.cos(th) * r, y + Math.sin(th) * r, c, a); if (r > 6) put(b, x + dir * (Math.cos(th) * r - 1), y + Math.sin(th) * r, c, a * 0.5); }
  }
}
// 雪けむり・水しぶきの小さな粒（col）
export function puffAt(b, x, y, age, m, L, col, n = 4) {
  const c = litC(col, L);
  for (let k = 0; k < n; k++) { const ph = (age * 1.8 + k / n) % 1, dx = (hash(k, 3) - 0.5) * m * 0.7 * (0.4 + ph); put(b, x + dx, y - 1 - ph * m * 0.25 - Math.sin(ph * Math.PI) * 2, c, 0.85 * (1 - ph)); }
}
// 石で木の実を割る：前の地面に 石（灰）と 木の実（茶）・たたくたびに小さな粒・おわりは2つに割れる
export function toolAt(b, x, y, dir, age, m, L, stone, soil) {
  const s = litC(stone, L), sl = s.map((v) => Math.min(255, v * 1.3 + 12)), sd = s.map((v) => v * 0.7), nut = litC([150, 98, 54], L), nd = nut.map((v) => v * 0.68), w = Math.max(2, Math.round(m / 9));
  for (let k = 0; k <= w; k++) { put(b, x + dir * k, y, sd); put(b, x + dir * k, y - 1, k === 0 ? sl : s); } // 石（光は左上）
  if (w > 2) put(b, x + dir, y - 2, sl);
  const nx = x + dir * (w + 2), split = age > 3.1, gap = split ? Math.min(2, Math.round((age - 3.1) * 4)) : 0;
  for (const [dx, sh] of split ? [[-1 - gap, 0], [1 + gap, 0]] : [[0, 0], [dir, 0]]) { put(b, nx + dx, y, nd); put(b, nx + dx, y - 1, nut); } // 木の実（2つに割れて ころがる）
  const hit = (age * 1.4) % 1;
  if (!split && hit < 0.18 && age > 0.4) { const sp = litC([255, 248, 222], L); put(b, nx, y - 3, sp, 0.9); put(b, nx - 1, y - 2, sp, 0.6); put(b, nx + 1, y - 2, sp, 0.6); put(b, nx + dir * 2, y - 1, litC(soil, L), 0.7); } // コツン（光と かけら）
}
// 土を盛る（もぐる子）：前に土の山（gx は窓の x・h は高さ）。年が たつと 少しずつ ならす
export function moundAt(b, x, y, w, h, L, soil) {
  const c = litC(soil, L).map((v) => v * 0.9), lc = c.map((v) => Math.min(255, v * 1.42 + 8)), dc = c.map((v) => v * 0.62);
  for (let dx = -w; dx <= w; dx++) { const hh = Math.round(h * Math.sqrt(Math.max(0, 1 - (dx / (w + 0.5)) ** 2))); for (let k = 0; k <= hh; k++) put(b, x + dx, y - k, k === hh && dx <= 0 ? lc : dx > w * 0.3 || k === 0 ? dc : c); } // 光は左上・足もとと右は かげ
}
// ハートのかわりの 小さな光（求愛ダンス・春）
export function petalAt(b, x, y, age, L, col) {
  const c = litC(col, L);
  for (let k = 0; k < 2; k++) { const ph = (age * 0.7 + k * 0.5) % 1; if (Math.sin(age * 8 + k * 3) > 0) put(b, x + (k ? 2 : -2) + Math.sin(ph * 6) , y - ph * 6, c, 0.8 * (1 - ph)); }
}

// ---- えらび方の表 ----
// 体型ごとの得意技（いま描いている部位と体型でできる物）。sap＝かしこい命は 石を使う
export function movesOf(dna, traits, opt = {}) {
  const p = dna.bodyPlan, out = [];
  if (p === 'avian') out.push('perch', 'preen');
  if (p === 'serpent') out.push('coil', 'flick');
  if (p === 'hopper') out.push(opt.frog ? 'tongue' : 'preen');
  if (p === 'bat') out.push('hang');
  if (p === 'fluff') out.push('roll');
  if (p === 'theropod') out.push('roar');
  if (p === 'insect') out.push(opt.fly || opt.butterfly ? 'flower' : 'preen');
  if (p === 'digger') out.push('mound');
  if (p === 'quad') out.push('wag', 'stretch');
  if ((traits.sapience ?? 0) >= 0.55 && !opt.fly && !opt.swim && p !== 'blob' && p !== 'crystal' && p !== 'floater' && p !== 'fish') out.push('tool');
  return out;
}
// 動きの長さ（秒）
export const MOVE_SEC = { perch: 11, preen: 3, coil: 8, flick: 2.6, tongue: 2.6, hang: 30, roll: 4, roar: 2.6, flower: 14, mound: 4, wag: 2.6, stretch: 2.4, tool: 5,
  shelter: 14, bathe: 5, frolic: 4, gaze: 4, startle: 3.4, tag: 5, court: 5.6 };
// 歩きながらする物（ほかは止まって）
export const MOVE_WALK = new Set(['roll', 'frolic', 'tag', 'startle', 'shelter']);
export { cl as clamp01 };
