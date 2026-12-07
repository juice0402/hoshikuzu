// 低い解像度の画面に、色の役わりの配列を整数ピクセルで置く小さな道具（補間なし）
export function makeBuffer(W, H) {
  const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(W, H) : Object.assign(document.createElement('canvas'), { width: W, height: H });
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(W, H);
  return { c, ctx, img, W, H, d: img.data };
}
export function clear(b, [r, g, bl]) {
  const d = b.d;
  for (let i = 0; i < d.length; i += 4) { d[i] = r; d[i + 1] = g; d[i + 2] = bl; d[i + 3] = 255; }
}
export function px(b, x, y, col) {
  x |= 0; y |= 0;
  if (x < 0 || y < 0 || x >= b.W || y >= b.H || !col) return;
  const i = (y * b.W + x) * 4;
  b.d[i] = col[0]; b.d[i + 1] = col[1]; b.d[i + 2] = col[2]; b.d[i + 3] = 255;
}
// すきとおった画面にする（まえの層用。px で置いた所だけ見える）
export function clearT(b) { b.d.fill(0); }
export function rectFill(b, x0, y0, w, h, col) {
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) px(b, x, y, col);
}
// pixels（役わり）＋ palette → 左上 (x, y) に置く。flip で左右反転。tint で色をくすませる（遺跡など）
export function blit(b, pixels, palette, x, y, flip = false, tint = null, clip = null) {
  const n = pixels.length;
  for (let yy = 0; yy < n; yy++) for (let xx = 0; xx < n; xx++) {
    const v = pixels[yy][flip ? n - 1 - xx : xx];
    if (!v) continue;
    let col = palette[v];
    if (!col) continue;
    const X = x + xx, Y = y + yy;
    if (clip && (X < clip[0] || Y < clip[1] || X >= clip[2] || Y >= clip[3])) continue;
    if (tint) col = mix(col, tint[0], tint[1]);
    px(b, X, Y, col);
  }
}
export const mix = (a, b, t) => [Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t), Math.round(a[2] + (b[2] - a[2]) * t)];
export function hsl(h, s, l) {
  h = ((h % 360) + 360) % 360; s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)];
}
export function present(b, ctx, scale, ox, oy) {
  b.ctx.putImageData(b.img, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(b.c, ox, oy, b.W * scale, b.H * scale);
}
