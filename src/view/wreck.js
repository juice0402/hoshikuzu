// くだけた星を宇宙の窓で（12/9 夜・ルール版9 の2回め・絵だけ）
//   くだける途中（planet.shatter）：惑星に光るわれめがのびる → さいごは かけらが すこしずつ はなれる
//   星屑の間（wreck）：前の星の色（材料 choice・accent・hue）のかけらが円盤をまわる。円盤も前の星の色にそまる
//   くだけた直後（前のこまで くだける途中を見ていた時だけ・開いた時と早回しのあとは なし）：かけらが外へとび散って光る
import { mix, hsl } from './pixels.js';

const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const hash = (i, s) => { const h = Math.sin(i * 12.9898 + s * 78.233) * 43758.5453; return h - Math.floor(h); };
const MAT = { rock: [200, 142, 98], ice: [150, 204, 244], mystic: [192, 140, 250] };
const BURST = 6; // とび散る秒

// 前の星の色（2〜3色）
export function wreckColors(w) {
  if (!w) return null;
  const a = MAT[w.choice] || MAT.rock, b = MAT[w.accent] || mix(a, [255, 255, 255], 0.25), out = [a, b];
  if (w.hue) out.push(hsl(w.hue, 50, 62));
  return out;
}
export const wreckTint = (w) => { const c = wreckColors(w); return c ? mix(c[0], c[1], 0.35) : null; };

const mem = { saw: null, burstT: null, key: null };
// 毎こま：くだける途中を見たか・とび散りの始まり（calm＝開いた時・早回しの間は演出しない）
export function wreckClock(v, t, calm) {
  if (v.planet?.shatter) { mem.saw = calm ? null : t; mem.burstT = null; return; }
  if (v.planet) { mem.saw = null; mem.burstT = null; return; }
  const k = v.wreck ? `${v.wreck.key}:${v.wreck.cycle}` : null;
  if (k !== mem.key) { mem.key = k; if (k && mem.saw != null && t - mem.saw < 5 && !calm) mem.burstT = t; mem.saw = null; }
}
export const burstAge = (t) => (mem.burstT == null ? Infinity : t - mem.burstT);

// くだける途中の惑星：光るわれめ（中心から外へ）・さいごは扇の形のかけらが外へずれる
export function shatterPlanet(b, cx, cy, R, p, t, bg) {
  const n = 7, W = b.W, H = b.H, d = b.d, x0 = Math.max(0, Math.floor(cx - R - 1)), x1 = Math.min(W - 1, Math.ceil(cx + R + 1)), y0 = Math.max(0, Math.floor(cy - R - 1)), y1 = Math.min(H - 1, Math.ceil(cy + R + 1));
  const sep = p > 0.8 ? ((p - 0.8) / 0.2) ** 2 * R * 0.55 : 0, glow = 0.7 + 0.3 * Math.sin(t * 7);
  const secOf = (x, y) => { const a = Math.atan2(y - cy, x - cx) + Math.PI + Math.sin(Math.hypot(x - cx, y - cy) * 0.35) * 0.12; return Math.floor((a / (Math.PI * 2)) * n) % n; };
  if (sep >= 0.5) { // かけらをずらす（円の中を写して、扇ごとに外へ）
    const w = x1 - x0 + 1, h = y1 - y0 + 1, src = new Uint8ClampedArray(w * h * 4), inn = new Uint8Array(w * h), hot = cl(1 - sep / (R * 0.45)) * glow; // すきまは中の光（はなれるほど暗い宇宙に）
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const q = (y - y0) * w + (x - x0), o = (y * W + x) * 4; if (Math.hypot(x - cx, y - cy) <= R + 0.5) { inn[q] = 1; { src.set(d.subarray(o, o + 4), q * 4); d[o] = bg[o] + (255 - bg[o]) * hot; d[o + 1] = bg[o + 1] + (130 - bg[o + 1]) * hot; d[o + 2] = bg[o + 2] + (50 - bg[o + 2]) * hot; } } }
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const q = (y - y0) * w + (x - x0); if (!inn[q]) continue;
      const k = secOf(x, y), a = ((k + 0.5) / n) * Math.PI * 2 - Math.PI, s = sep * (0.8 + 0.4 * hash(k, 3));
      const X = Math.round(x + Math.cos(a) * s), Y = Math.round(y + Math.sin(a) * s); if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
      const o = (Y * W + X) * 4; d[o] = src[q * 4]; d[o + 1] = src[q * 4 + 1]; d[o + 2] = src[q * 4 + 2];
    }
  }
  // われめ（扇のさかいめが光る・のびていく）
  const reach = R * cl(p * 1.4);
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 - Math.PI;
    for (let r = 0; r < reach; r += 0.7) {
      const aa = a + Math.sin(r * 0.35) * 0.12, X = Math.round(cx + Math.cos(aa) * (r + (sep ? sep * 0.5 : 0))), Y = Math.round(cy + Math.sin(aa) * (r + (sep ? sep * 0.5 : 0)));
      if (X < 0 || Y < 0 || X >= W || Y >= H || sep >= 0.5) continue;
      const o = (Y * W + X) * 4, f = glow * (1 - r / (R * 1.6)); d[o] = Math.max(d[o], 255 * f); d[o + 1] = Math.max(d[o + 1], 150 * f); d[o + 2] = Math.max(d[o + 2], 60 * f);
    }
  }
  return { sep, n };
}

// 星屑の間：前の星のかけら（大きめのつぶ・左上が明るい）。くだけた直後は外へとび散る
export function drawWreck(b, sp, v, t, add) {
  const w = v.wreck, cols = wreckColors(w); if (!cols) return null;
  const [cx, cy] = sp.center, age = burstAge(t), bu = age < BURST ? age / BURST : 1, ease = 1 - (1 - bu) ** 3;
  const n = Math.max(4, Math.min(14, Math.ceil(4 + (v.shards || 0) / 10))), tilt = -0.28, ca = Math.cos(tilt), sa = Math.sin(tilt), out = [];
  for (let i = 0; i < 14; i++) {
    const fade = i < n ? 1 : 0; if (!fade) continue;
    const r0 = sp.R * 0.4, rf = sp.R * (0.6 + hash(i, 1) * 1.3), r = r0 + (rf - r0) * ease, sz = 2 + (hash(i, 2) > 0.4 ? 1 : 0) + (hash(i, 5) > 0.75 ? 1 : 0) + (hash(i, 6) > 0.92 ? 1 : 0);
    const a = hash(i, 4) * Math.PI * 2 + t * (0.35 / Math.max(1, r / 12)) + (1 - ease) * 2;
    const x = Math.cos(a) * r, y = Math.sin(a) * r * (0.32 + (1 - ease) * 0.68), X = Math.round(cx + x * ca - y * sa), Y = Math.round(cy + x * sa + y * ca), c = cols[i % cols.length];
    for (let yy = 0; yy < sz; yy++) for (let xx = 0; xx < sz; xx++) { if ((xx === 0 || xx === sz - 1) && (yy === 0 || yy === sz - 1) && sz > 2) continue; const lit = xx + yy <= 1 ? 1.2 : xx + yy >= sz ? 0.55 : 0.85; add(b, X + xx, Y + yy, c.map((q) => Math.min(255, q * lit)), 0.95); } // 角を落とした岩・左上が明るい
    if (bu < 1) add(b, X - Math.cos(a) * 2, Y - Math.sin(a) * 1, [255, 220, 170], 0.6 * (1 - bu)); // とび散る尾
    out.push([X, Y]);
  }
  return { bits: out, burst: bu < 1 ? 1 - bu : 0 };
}
// なめらかな光：くだける途中の芯の光・とび散る時の白い光
export function wreckGlow(ctx, info, cx, cy, glowAt) {
  if (info.shatter) glowAt(ctx, cx, cy, info.planet?.R * 1.4 + 6, info.planet?.R * 1.4 + 6, '255,140,70', 0.18 + 0.3 * info.shatter);
  const wr = info.wreck; if (!wr) return;
  if (wr.burst > 0) glowAt(ctx, cx, cy, 40 + (1 - wr.burst) * 60, 40 + (1 - wr.burst) * 60, '255,236,210', 0.7 * wr.burst ** 2);
  for (const [x, y] of wr.bits.slice(0, 8)) glowAt(ctx, x + 0.5, y + 0.5, 3, 3, '255,220,190', 0.25);
}
