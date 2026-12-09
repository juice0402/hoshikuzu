// 風（毎こま）：手前の草の葉がゆれる・雲の影が地面を流れる
import { K } from './terrain.js';
import { rowOf, scaleAt } from './things.js';

// 草の葉：根もとの色を少し明るくして、上へのばす。さきは風でゆれる（強い風・雨の日は大きく）
// se（季節・season.js）：雪の下の葉は出さない・春は葉のさきに小さな花
const FL = [[250, 246, 236], [255, 214, 80], [246, 150, 190], [190, 150, 240]];
// 葉のまがり (k/h)^1.5 は、葉の長さ h ごとに表にとっておく（12/9：葉ごとに ** を何回も計算して重かった。値は同じ）
const BEND = [];
const bend = (k, h) => { let a = BEND[h]; if (!a) { a = BEND[h] = new Float64Array(h + 1); for (let j = 0; j <= h; j++) a[j] = (j / h) ** 1.5; } return a[k]; };
// 葉ごとの ゆれの位置の分 sin・cos（gx・y で決まる）は、葉の一覧ごとに1回（12/9：葉ごとに毎こま sin を計算して重かった）
const phases = new WeakMap();
function phaseOf(B) {
  let p = phases.get(B);
  if (!p || p.n !== B.length) {
    const m = B.length >> 2, s = new Float64Array(m), c = new Float64Array(m);
    for (let j = 0; j < m; j++) { const a = B[j * 4] * 0.21 + B[j * 4 + 1] * 0.13; s[j] = Math.sin(a); c[j] = Math.cos(a); }
    p = { n: B.length, s, c }; phases.set(B, p);
  }
  return p;
}
export function drawBlades(b, g, vm, cam, wx, t, se = null) {
  const W = b.W, d = b.d, B = g.blades, wind = wx.wind, snowy = g.snowy, fl = se ? se.flowers * 0.3 : 0;
  const T = t * (1.6 + Math.abs(wind) * 0.8), sT = Math.sin(T), cT = Math.cos(T), ph = phaseOf(B);
  for (let i = 0; i < B.length; i += 4) {
    const gx = B[i], y = B[i + 1], h = B[i + 2], z = B[i + 3] / 100, x = cam.x(gx, z);
    if (x < 1 || x >= W - 1 || vm[y * W + x] !== K.GROUND || (snowy && snowy[y * g.W + gx])) continue;
    const hv = fl > 0 ? (Math.sin(gx * 7.13 + y * 3.71) * 43758.5) % 1 : 1, flower = hv > 0 && hv < fl ? FL[Math.floor(hv * 1000) % 4] : null;
    const o0 = (y * W + x) * 4, r = d[o0] * 1.18 + 6, gg = d[o0 + 1] * 1.2 + 8, bb = d[o0 + 2] * 1.1;
    const sway = (sT * ph.c[i >> 2] + cT * ph.s[i >> 2]) * Math.min(1.6, Math.abs(wind)) * Math.sign(wind || 1); // sin(t の分 + 葉の分)。もとの式とのちがいは 1e-12 ほど
    for (let k = 1; k <= h; k++) {
      const X = x + Math.round(sway * bend(k, h)), Y = y - k;
      if (Y < 0 || X < 0 || X >= W) continue;
      const o = (Y * W + X) * 4, f = k === h ? 1.12 : 1;
      if (flower && k === h) { const s = Math.max(0.22, Math.min(1.05, (d[o0] + d[o0 + 1] + d[o0 + 2]) / 270)); d[o] = flower[0] * s; d[o + 1] = flower[1] * s; d[o + 2] = flower[2] * s; continue; } // 花の明るさは足もとの光に合わせる
      d[o] = r * f; d[o + 1] = gg * f; d[o + 2] = bb * f;
    }
  }
}

// 雲の影：日が出ている間、雲の下の地面と水を少し暗く（雲といっしょに流れる）
export function drawCloudShadows(b, g, vm, clouds, L, model, t) {
  if (L.key[1] < 0.2 || L.over > 0.6) return;
  const W = b.W, H = b.H, d = b.d, wind = model.fixed.wind, dark = 1 - 0.22 * Math.min(1, L.key[1]);
  for (const c of clouds) {
    const span = W + c.w + 40, cx = ((((c.x0 + t * c.sp * wind * 0.8) % span) + span) % span) - c.w - 20 + c.w / 2 - L.dir * 18;
    const z = 0.3 + c.far * 0.65, cy = rowOf(g, z), rx = c.w * 0.75 * scaleAt(z) * 1.6, ry = Math.max(2, rx * 0.22);
    for (let y = Math.max(g.HZ + 2, Math.floor(cy - ry)); y < Math.min(H, cy + ry); y++) for (let x = Math.max(0, Math.floor(cx - rx)); x < Math.min(W, cx + rx); x++) {
      const q = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2, k = vm[y * W + x];
      if (q > 1 || (q > 0.75 && (x + y) & 1) || (k !== K.GROUND && k !== K.WATER && k !== K.ICE)) continue;
      const o = (y * W + x) * 4; d[o] *= dark; d[o + 1] *= dark; d[o + 2] *= dark * 1.03;
    }
  }
}
