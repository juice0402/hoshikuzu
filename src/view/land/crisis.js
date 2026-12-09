// 星の危機を窓で（12/9 夜・ルール版9 の2回め・絵だけ）：予兆（omen）と山場（peak）の強さ＝しくみの crisis.signs（0〜1）
//   sun＝太陽が大きく白く・空が白っぽい・草が枯れる／asteroid＝空に光る点が日ごとに大きく（山場は流れ星）／core＝オーロラが消える・空がうすく暗い青・風が強い
//   hot＝もや・地平のゆらぎ・草が黄色く／ice＝雪と氷がふえつづける・海が凍る／quake＝ときどき景色が小さくゆれる（1〜2ドット・窓わくと部屋はゆらさない）
//   防いだ（avert のできごと）：空がすっと晴れて、町の上に知恵の色の光
//   くだける（planet.shatter）：空が赤く・地面がわれて光る・ゆれる → さいごに景色が下へ流れて宇宙へ（コロニーが飛び立つ）
import { mix } from '../pixels.js';
import { K } from './terrain.js';
import { ACT_COL } from './touch.js';

const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const hash = (i, s) => { const h = Math.sin(i * 12.9898 + s * 78.233) * 43758.5453; return h - Math.floor(h); };

// 季節の見た目に重ねる（地形の色は季節と同じしくみで、段が変わった時だけぬりなおす）
export function crisisSeason(SE, cr) {
  const s = cr.signs, heat = Math.max(s.heat, s.sun * 0.8), cold = s.cold, o = { ...SE };
  if (heat > 0.05) { o.wet = Math.min(o.wet, -Math.min(1, heat * 1.8)); o.snow *= 1 - heat; o.ice *= 1 - heat; o.flowers *= 1 - heat; o.leaf = Math.min(o.leaf, 1 - heat * 0.6); o.summer = Math.max(o.summer, heat * 0.6); }
  if (cold > 0.05) { o.snow = Math.max(o.snow, cold * 0.95); o.ice = Math.max(o.ice, Math.max(s.sea * 1.6, cold * 0.8)); o.winter = Math.max(o.winter, cold); o.iceMul = 1 + cold * 5; /* 海が沖まで凍っていく */ o.leaf = Math.min(o.leaf, 1 - cold); o.flowers *= 1 - cold; }
  o.dry = cr.kind === 'hot' || cr.kind === 'sun' ? s.sea || s.heat * 0.5 : 0; // 海が岸から干あがる
  const q = (x) => Math.round(x * 10);
  o.tone = [o.spring, o.summer, o.autumn, o.winter, o.wet].map(q).join(',');
  o.key = `${o.tone}|${q(o.snow)}|${q(o.ice)}|${q(o.leaf)}|${q(o.flowers)}|${q(o.dry)}|${q(o.iceMul || 1)}`;
  return o;
}
// 天気（風・日ざし・雪）：lightAt の前に
export function crisisWeather(wx, cr) {
  const s = cr.signs, o = { ...wx };
  o.wind = wx.wind * (1 + s.air * 2.5);
  o.heat = Math.max(wx.heat, s.heat * 0.8, s.sun * 0.5);
  const dry = Math.max(0, 1 - Math.max(s.heat, s.sun) * 2.6), frz = Math.min(1, s.cold * 1.6); // 暑い時は雨がやむ・寒い時は雨が雪に
  o.snow = Math.max(wx.snow, s.cold * 0.5, wx.rain * frz); o.frost = Math.max(wx.frost, s.cold * 0.6);
  o.rain = wx.rain * dry * (1 - frz); o.wet = (wx.wet ?? 0) * dry;
  o.over = wx.over * (1 - s.sun * 0.7) * (0.4 + 0.6 * dry);
  return o;
}
// 空の色と光
export function crisisLight(L, cr) {
  const s = cr.signs, o = { ...L };
  if (s.sky > 0.02 && (cr.kind === 'sun' || cr.kind === 'hot')) { const hot = cr.kind === 'hot', f = Math.min(0.9, s.sky * (hot ? 1.1 : 0.7)); o.zen = mix(o.zen, hot ? [236, 190, 140] : [236, 240, 248], f); o.hor = mix(o.hor, hot ? [246, 168, 104] : [252, 250, 240], Math.min(0.9, f * 1.1)); o.hazeC = mix(o.hazeC, o.hor, 0.6); }
  if (s.sun > 0.02) o.key = o.key.map((c) => c * (1 + s.sun * 0.35));
  if (s.air > 0.02) { o.zen = mix(o.zen, [14, 24, 84], Math.min(0.85, s.air * 1.2)); o.hor = mix(o.hor, [40, 60, 132], Math.min(0.7, s.air * 0.9)); o.hazeC = mix(o.hazeC, o.hor, 0.4); } // 空気がうすい：暗い青
  if (s.cold > 0.02) { o.zen = mix(o.zen, [196, 212, 234], s.cold * 0.25); o.hor = mix(o.hor, [214, 226, 240], s.cold * 0.3); }
  return o;
}

// 空の絵（ドット）：大きく白い太陽・光る点と流れ星
export function drawCrisisSky(b, mask, info, cr, sun, model) {
  const { W, HZ, t } = info, d = b.d, s = cr.signs;
  const put = (x, y, c, a) => { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= W || y >= HZ + 2 || mask[y * W + x] !== K.SKY) return; const o = (y * W + x) * 4; for (let q = 0; q < 3; q++) d[o + q] += (c[q] - d[o + q]) * a; };
  if (cr.kind === 'sun' && sun.x != null && sun.elev > -0.1) { // 太陽が大きく白く
    const r = Math.round(model.sky.sun * (1 + s.sun * 1.4)), sx = Math.round(sun.x * W), sy = Math.round(HZ - sun.elev * HZ * 0.92);
    for (let y = -r - 1; y <= r + 1; y++) for (let x = -r - 1; x <= r + 1; x++) { const q = Math.hypot(x, y); if (q <= r + 0.4) put(sx + x, sy + y, q < r - 1.2 ? [255, 255, 250] : [255, 250, 226], 0.9); }
  }
  if (s.rock > 0.02) { // 空に光る点（日ごとに大きく）・山場は流れ星
    const px = W * 0.72, py = HZ * 0.2, r = 0.5 + s.rock * 3, tw = 0.8 + 0.2 * Math.sin(t * 3);
    for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) { const q = Math.hypot(x, y); if (q <= r) put(px + x, py + y, [255, 236, 210], tw * (q < r - 0.8 ? 1 : 0.6)); }
    put(px + r + 1, py, [255, 220, 190], 0.3 * tw); put(px - r - 1, py, [255, 220, 190], 0.3 * tw);
    if (info.lights.length < 60) info.lights.push([Math.round(px), Math.round(py), '255,226,190', 3 + s.rock * 6, 0.35 + s.rock * 0.3]);
    const n = cr.stage === 'peak' ? Math.round(2 + s.rock * 5) : 0;
    for (let i = 0; i < n; i++) { const ph = (t * 0.6 + hash(i, 1)) % 1, x0 = hash(i, 2) * W * 1.2, y0 = hash(i, 3) * HZ * 0.5; for (let k = 0; k < 7; k++) put(x0 - (ph * 30 + k) * 1.6, y0 + (ph * 30 + k) * 0.9, [255, 240, 220], (1 - k / 7) * (1 - ph)); }
  }
}
// くだける：空が赤く・光が赤い
export function shatterLight(L, p) {
  return { ...L, zen: mix(L.zen, [120, 26, 18], p * 0.7), hor: mix(L.hor, [255, 96, 44], p * 0.6), hazeC: mix(L.hazeC, [200, 70, 40], p * 0.5), key: L.key.map((c, j) => c * [1.1, 0.75, 0.6][j] ** p) };
}
// なめらかな光：白い太陽のにじみ・地平のもや・防いだ時の光
export function drawCrisisGlow(ctx, info) {
  const { W, H, HZ, L, sun } = info, cr = info.crisis, g = (x, y, r, c, a) => { const gr = ctx.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(${c},${a})`); gr.addColorStop(1, `rgba(${c},0)`); ctx.fillStyle = gr; ctx.fillRect(x - r, y - r, r * 2, r * 2); };
  if (cr && cr.kind === 'sun' && sun.x != null && sun.elev > -0.1) g(sun.x * W, HZ - sun.elev * HZ * 0.92, W * (0.3 + cr.signs.sun * 0.4), '255,252,240', 0.25 * cr.signs.sun);
  if (cr && cr.signs.heat > 0.05) { const a = (cr.kind === 'hot' ? 0.4 : 0.2) * cr.signs.heat, gr = ctx.createLinearGradient(0, HZ - H * 0.18, 0, HZ + H * 0.08); gr.addColorStop(0, 'rgba(255,190,130,0)'); gr.addColorStop(0.7, `rgba(255,186,120,${a})`); gr.addColorStop(1, 'rgba(255,190,130,0)'); ctx.fillStyle = gr; ctx.fillRect(0, HZ - H * 0.18, W, H * 0.26); } // 地平のもや
  if (info.avert > 0) { // 防いだ：空がすっと明るく・町の上に知恵の色
    const a = info.avert, c = ACT_COL.wisdom.join(',');
    const gr = ctx.createLinearGradient(0, 0, 0, HZ); gr.addColorStop(0, `rgba(230,240,255,${0.18 * a})`); gr.addColorStop(1, 'rgba(230,240,255,0)'); ctx.fillStyle = gr; ctx.fillRect(0, 0, W, HZ);
    for (const s of (info.towns || []).slice(0, 6)) g(s.x + s.w / 2, s.top - 4, Math.max(6, (s.n ?? s.w) * 0.7), c, 0.45 * a); // 光の大きさは四角から（町の場所は絵のある所・things.js の inkBox）
  }
  if (info.shatter > 0) { const gr = ctx.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, `rgba(255,80,40,${0.22 * info.shatter})`); gr.addColorStop(1, `rgba(255,120,40,${0.1 * info.shatter})`); ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H); }
}

// ゆれ：ときどき（4秒に1回ほど・0.8秒）景色だけを横に1〜2ドット（なめらかに行って戻る）
export function quakeOffset(q, t) {
  if (q < 0.05) return 0;
  const P = 4.5 - q * 2.5, ph = (t % P) / P, dur = 0.8 / P;
  if (ph > dur) return 0;
  const A = q > 0.6 ? 2 : 1;
  return Math.round(Math.sin((ph / dur) * Math.PI * 4) * A * Math.sin((ph / dur) * Math.PI));
}
export function shiftScene(b, dx, dy = 0, fill = [6, 8, 18]) {
  if (!dx && !dy) return;
  const { W, H, d } = b, row = W * 4;
  if (dy > 0) { // 下へ流す（上は宇宙の色）
    d.copyWithin(dy * row, 0, (H - dy) * row);
    for (let y = 0; y < Math.min(H, dy); y++) for (let x = 0; x < W; x++) { const o = y * row + x * 4, st = hash(x, y + Math.floor(dy / 3)) > 0.985; d[o] = st ? 220 : fill[0]; d[o + 1] = st ? 226 : fill[1]; d[o + 2] = st ? 255 : fill[2]; }
  }
  if (dx) for (let y = 0; y < H; y++) { const o = y * row; if (dx > 0) { d.copyWithin(o + dx * 4, o, o + (W - dx) * 4); for (let x = 0; x < dx; x++) d.copyWithin(o + x * 4, o + dx * 4, o + dx * 4 + 4); } else { const k = -dx; d.copyWithin(o, o + k * 4, o + row); for (let x = W - k; x < W; x++) d.copyWithin(o + x * 4, o + (W - k - 1) * 4, o + (W - k) * 4); } }
}
// くだける：地面がわれて光る（すじがのびていく）
export function drawCracks(b, vm, info, p) {
  const { W, H, HZ, t } = info, d = b.d, n = Math.round(6 + p * 12);
  for (let i = 0; i < n; i++) {
    const y0 = HZ + 4 + hash(i, 2) * (H - HZ - 8), near = (y0 - HZ) / (H - HZ); // 手前ほど太く長い
    let x = hash(i, 1) * W, y = y0;
    const len = (12 + hash(i, 3) * 46) * (0.5 + near) * cl(p * 1.8 - i * 0.04), glow = 0.75 + 0.25 * Math.sin(t * 6 + i), wide = near > 0.45 ? 2 : 1;
    for (let k = 0; k < len; k++) {
      x += hash(i * 7 + k, 4) > 0.5 ? 1 : -1; y += hash(i, k) > 0.55 ? 1 : 0;
      for (let w = 0; w < wide; w++) {
        const X = (x | 0) + w, Y = y | 0; if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
        const m = vm[Y * W + X]; if (m !== K.GROUND && m !== K.ICE) continue;
        const o = (Y * W + X) * 4; d[o] = 255 * glow; d[o + 1] = (130 + 80 * glow) * glow; d[o + 2] = 60 * glow;
      }
      if (k === 7 && i < 8 && info.lights.length < 40) info.lights.push([x | 0, y | 0, '255,140,60', 3 + wide, 0.4 * glow]); // にじむ光は少しだけ（光の数が多いと なめらかな光が重い）
    }
  }
}
// 防いだ時の光（avert のできごとを見た時から8秒）・くだける進み（1秒に1こまの段を、なめらかに）
const mem = { avertT: -1e9, avertSeen: null, sp: 0, st: null };
export function avertGlow(v, t, quiet, force = false) {
  const H = v.history || []; let e = null;
  for (let i = H.length - 1; i >= 0 && i >= H.length - 40; i--) if (H[i].type === 'avert') { e = H[i]; break; }
  const id = e ? `${e.t}:${e.tags?.kind}` : null;
  if (id && id !== mem.avertSeen) { if (mem.avertSeen !== null && !quiet) mem.avertT = t; mem.avertSeen = id; }
  if (mem.avertSeen === null) mem.avertSeen = id || '';
  const age = force ? 2 : t - mem.avertT;
  return age < 0 || age > 8 ? 0 : Math.min(1, age / 0.6) * Math.min(1, (8 - age) / 3);
}
export function shatterSmooth(p, t) {
  if (p == null) { mem.st = null; return null; }
  if (mem.st == null || p < mem.sp - 0.2) mem.sp = p;
  const dt = Math.min(0.25, Math.max(0, t - (mem.st ?? t))); mem.st = t;
  mem.sp += (p - mem.sp) * Math.min(1, dt * 1.2);
  return mem.sp;
}
