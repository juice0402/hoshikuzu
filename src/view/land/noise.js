// 地上用のなめらかな乱数（どこまでも続く2次元・表なし）。seed ごとに別の模様
const frac = (v) => v - Math.floor(v);
function hashSeed(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; }
export function makeNoise2(seed, oct = 4) {
  const k = hashSeed(String(seed)) * 1000 + 13.7;
  const h = (i, j) => frac(Math.sin(i * 127.1 + j * 311.7 + k) * 43758.5453);
  const one = (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = h(i, j) + (h(i + 1, j) - h(i, j)) * sx, b = h(i, j + 1) + (h(i + 1, j + 1) - h(i, j + 1)) * sx;
    return a + (b - a) * sy;
  };
  let norm = 0;
  for (let o = 0; o < oct; o++) norm += 0.5 ** o;
  return (x, y) => { let s = 0, f = 1, a = 1; for (let o = 0; o < oct; o++) { s += one(x * f + o * 17.3, y * f - o * 9.1) * a; f *= 2.03; a *= 0.5; } return s / norm; };
}
