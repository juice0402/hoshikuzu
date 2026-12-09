// 生き物のアクションの絵（12/9・絵と動きだけ・文字なし・血や痛そうな表現はしない）
//   姿：頭を下げる bow（食べる・水を飲む・巣づくり）・体を低く squash（眠る）。縮めたあとの絵から作って、とっておく（呼ぶ側の memo）
//   小さな粒：食べる時の草のゆれ・巣づくりと土にもぐる時の土ぼこり・新しい種の光の粒・冬ごもりの穴・雪の足あと
const hash = (x, y) => { const h = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return h - Math.floor(h); };

function rowsOf(img) {
  if (img.rows) return img.rows;
  const px = img.pixels; let top = -1, bot = -1;
  for (let y = 0; y < px.length; y++) if (px[y].some((v) => v)) { if (top < 0) top = y; bot = y; }
  return (img.rows = [Math.max(0, top), Math.max(0, bot)]);
}
// 頭を下げる：上の半分を k ドット下へ（横向きの体は前の半分だけ・絵は右向き）
export function bowImg(img, k, front) {
  const n = img.pixels.length, old = img.pixels, px = old.map((r) => r.slice()), [top, bot] = rowsOf(img);
  const cut = top + Math.round((bot - top) * 0.55), x0 = front ? Math.floor(n * 0.5) : 0;
  for (let x = x0; x < n; x++) for (let y = top; y <= Math.min(bot, cut + k); y++) {
    const src = y - k;
    let v = src >= top && src <= cut ? old[src][x] : 0;
    if (!v && y > cut) v = old[y][x];
    px[y][x] = v;
  }
  return { pixels: px, palette: img.palette };
}
// 体を低く：足もとはそのままに、上から k 行ぶん つぶす
export function squashImg(img, k) {
  const n = img.pixels.length, old = img.pixels, [top, bot] = rowsOf(img), h = bot - top + 1;
  if (h - k < 2) return img;
  const px = Array.from({ length: n }, (_, y) => (y > bot ? old[y].slice() : new Array(n).fill(0)));
  for (let y = bot; y >= top + k; y--) { const src = bot - Math.round(((bot - y) * (h - 1)) / (h - 1 - k)); if (src >= top) px[y] = old[src].slice(); }
  return { pixels: px, palette: img.palette };
}

// 姿の名前 → 絵（memo は things.js の memo）。side：横向きの体（四つ足）なら頭は前の半分
export function poseImg(memo, key, img, pose, t, i, side) {
  const m = img.pixels.length, k1 = m >= 18 ? 2 : 1;
  if (pose === 'eat') { const b = Math.floor(t * 3 + i * 0.7) % 2 ? k1 : 0; return b ? memo(`po:${key}:${m}:b${b}${side ? 'f' : ''}`, () => bowImg(img, b, side)) : img; }
  if (pose === 'build') { const b = Math.floor(t * 2 + i) % 2 ? k1 : 0; return b ? memo(`po:${key}:${m}:b${b}${side ? 'f' : ''}`, () => bowImg(img, b, side)) : img; }
  if (pose === 'drink' || pose === 'dig') return memo(`po:${key}:${m}:b${k1 + (pose === 'dig' ? 1 : 0)}${side ? 'f' : ''}`, () => bowImg(img, k1 + (pose === 'dig' ? 1 : 0), side));
  if (pose === 'rest') { const base = Math.max(1, Math.round(m * 0.2)), k = base - (Math.floor(t / 1.7 + i * 0.4) % 2 && m >= 12 ? 1 : 0); return memo(`po:${key}:${m}:s${k}`, () => squashImg(img, k)); }
  return img;
}

// ---- 小さな粒（ドット・画面の座標）----
const put = (b, x, y, c, a = 1) => { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= b.W || y >= b.H) return; const o = (y * b.W + x) * 4; for (let q = 0; q < 3; q++) b.d[o + q] += (c[q] - b.d[o + q]) * a; };
const litC = (c, L) => c.map((v, q) => v * (L.amb[q] + L.key[q] * 0.8));
// 食べる時：口もとの草が小さくゆれる（2〜3本）
export function grassAt(b, x, y, m, t, L, col) {
  const c = litC(col, L), h = Math.max(1, Math.round(m / 10));
  for (let k = 0; k < 3; k++) { const sw = Math.round(Math.sin(t * 9 + k * 2) * (k === 1 ? 1 : 0.6)); for (let j = 0; j < h + (k === 1 ? 1 : 0); j++) put(b, x + k - 1 + (j === h ? sw : 0), y - j, c); }
}
// 土ぼこり（巣づくり・土にもぐる）
export function dustAt(b, x, y, t, L, soil, n = 3) {
  const c = litC(soil, L);
  for (let k = 0; k < n; k++) { const ph = (t * 1.6 + k / n) % 1; put(b, x + (k - (n - 1) / 2) * 2 + Math.sin(k * 3) * ph * 2, y - 1 - ph * 3, c, 0.85 * (1 - ph)); }
}
// 新しい種が来た時の、小さな光の粒（ドットのまたたき＋なめらかな光の層 info.lights）
export function sparkleAt(b, info, x, y, m, age, col = null) { // col：きっかけの操作の色（touch.js の causeColor）
  if (age < 0 || age > 4) return;
  const a = Math.min(1, age * 2) * Math.min(1, (4 - age) / 1.5);
  for (let k = 0; k < 6; k++) {
    const ph = (age * 0.8 + k / 6) % 1, sx = x + (hash(k, 1) - 0.5) * m * 1.4, sy = y - ph * m * 0.9 - hash(k, 2) * m * 0.3;
    if (Math.sin(age * 9 + k * 2) > 0.2) put(b, sx, sy, col || [255, 250, 210], a * (1 - ph));
    if (k < 3 && info.lights.length < (col ? 76 : 50)) info.lights.push([Math.round(sx), Math.round(sy), col ? `${col[0]},${col[1]},${col[2]}` : '255,240,190', col ? 2.4 : 1.6, (col ? 0.5 : 0.35) * a * (1 - ph), col ? 1 : 0]);
  }
}
// 冬ごもりの穴（雪の上の小さな穴）
export function holeAt(b, x, y, m, L) {
  const w = Math.max(1, Math.round(m * 0.14)), dark = [38, 34, 40].map((v, q) => v * (L.amb[q] + L.key[q] * 0.6));
  for (let k = -w; k <= w; k++) put(b, x + k, y, dark, Math.abs(k) === w ? 0.45 : 0.9);
  for (let k = -w + 1; k < w; k++) put(b, x + k, y - 1, dark, 0.5);
}
// 雪の足あと：足もとが雪の所だけ、少し暗く（古いほどうすく）
export function printsAt(b, prints, t, vm, snowAt) {
  for (const p of prints) {
    const age = t - p.t;
    if (age > 14 || age < 0) continue;
    const x = p.sx, y = p.y;
    if (x < 0 || y < 0 || x >= b.W || y >= b.H || !snowAt(p.gx, y)) continue;
    const o = (y * b.W + x) * 4, k = 0.86 + 0.12 * (age / 14);
    b.d[o] *= k; b.d[o + 1] *= k; b.d[o + 2] *= k * 1.02;
  }
}
