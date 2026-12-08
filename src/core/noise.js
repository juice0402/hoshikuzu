// なめらかな乱数（宇宙の惑星・地上・景色の地図で同じ物。しくみ src/sim/geo.js も使う）
import { makeRng } from './rng.js';

// なめらかな乱数を何段か重ねたもの（u：0..1 はくり返す・v：0..1）
export function makeNoise(seed, oct = 4) {
  const r = makeRng('planet-noise', seed);
  const layers = [];
  for (let o = 0; o < oct; o++) {
    const GX = 6 << o, GY = (3 << o) + 1, g = new Float32Array(GX * GY);
    for (let i = 0; i < g.length; i++) g[i] = r.next();
    layers.push({ GX, GY, g, amp: 0.5 ** o, off: r.next() });
  }
  const norm = layers.reduce((a, l) => a + l.amp, 0);
  return (u, v) => {
    let sum = 0;
    for (const { GX, GY, g, amp, off } of layers) {
      const x = (u + off) * GX, y = Math.min(GY - 1.001, Math.max(0, v * (GY - 1)));
      let i = Math.floor(x); const j = Math.floor(y), fx = x - i, fy = y - j;
      i = ((i % GX) + GX) % GX; const i1 = (i + 1) % GX;
      const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      const a = g[j * GX + i] + (g[j * GX + i1] - g[j * GX + i]) * sx, b = g[(j + 1) * GX + i] + (g[(j + 1) * GX + i1] - g[(j + 1) * GX + i]) * sx;
      sum += (a + (b - a) * sy) * amp;
    }
    return sum / norm;
  };
}

