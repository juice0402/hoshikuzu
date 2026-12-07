// 宇宙から見た惑星（コードのドット絵）。光を1ドットずつ当てる：
//   表面の地図（経度×緯度）＝ 色・高さ・つや・町あかり を、惑星の状態が変わったときだけ作る
//   毎回：球の面の向き＋高さの傾きで面を少し曲げる → 太陽の向きで明るさを段に（境目は網の目でまぜる）
//         → 海と氷のつや → 雲と雲の影 → 夜がわの町あかり → 生まれたての星の溶岩 → 空気のふち
// 色の数をしぼって段で塗るので、なめらかすぎずドット絵のまま。にじむ光は space.js の光の層で足す
import { makeRng } from '../core/rng.js';
import { hsl, mix } from './pixels.js';

const MW = 160, MH = 80; // 表面の地図（経度×緯度）
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => v / 16 - 0.47);
export const dither = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];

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

const LAND = { rock: 22, ice: 205, mystic: 285 };
// 色相を円の上でまぜる（b がなければ a のまま）
export const hueMix = (a, b, t) => (b == null ? a : a + ((((b - a) % 360) + 540) % 360 - 180) * t);
const SEA = { rock: 212, ice: 200, mystic: 172 };
export function rimColor(pv) {
  if (pv.pressure < 0.1) return [70, 70, 84];
  return pv.o2ratio > 0.15 ? [120, 180, 255] : pv.co2 > 0.5 ? [255, 168, 104] : [196, 160, 240];
}

// 惑星ごとの絵の材料（seed で決まる。傾き・地形・雲・町）
export function makePlanetArt(seed) {
  const r = makeRng('planet-art', seed);
  const art = { tilt: r.range(-0.42, 0.42), hN: makeNoise(`${seed}:h`, 5), cN: makeNoise(`${seed}:c`, 4), kN: makeNoise(`${seed}:k`, 3), key: '', geoR: -1 };
  const n = MW * MH;
  art.h = new Float32Array(n); art.c = new Float32Array(n); art.k = new Float32Array(n);
  for (let v = 0; v < MH; v++) for (let u = 0; u < MW; u++) {
    const i = v * MW + u, uu = (u + 0.5) / MW, vv = (v + 0.5) / MH;
    art.h[i] = art.hN(uu, vv);
    art.c[i] = art.cN(uu, 0.15 + vv * 0.7) * 0.5 + art.cN((uu * 3) % 1, vv) * 0.3 + art.hN((uu * 5) % 1, vv) * 0.2; // 雲は横に流れる帯＋ちぎれ雲
    art.k[i] = art.kN(uu, vv);
  }
  art.hs = Float32Array.from(art.h).sort(); art.cs = Float32Array.from(art.c).sort();
  art.col = new Uint8ClampedArray(n * 3); art.bump = new Float32Array(n); art.spec = new Uint8Array(n); art.city = new Uint8Array(n);
  return art;
}

// 表面の地図をぬりなおす（状態が少し変わった時だけ）
function paintMap(art, pv, civLights, heat) {
  const key = `${Math.round(heat * 5)}|${pv.choice}|${pv.accent}|${pv.hue}|${Math.round(pv.liquidCover * 40)}|${Math.round(pv.iceCover * 40)}|${Math.round(pv.plant * 20)}|${Math.round(pv.temperature / 6)}|${Math.round(pv.humidity * 20)}|${civLights}|${Math.round((pv.rugged || 0) * 10)}`;
  if (key === art.key) return;
  art.key = key;
  // 2つめにまぜた材料の色を3割まぜ、星ごとの色のずれ（hue）を足す
  const n = MW * MH, landH = hueMix(LAND[pv.choice] ?? 22, LAND[pv.accent], 0.3) + (pv.hue || 0), seaH = hueMix(SEA[pv.choice] ?? 212, SEA[pv.accent], 0.3) + (pv.hue || 0) * 0.6, mystic = pv.choice === 'mystic';
  const sl = pv.liquidCover < 0.01 ? -1 : art.hs[Math.min(n - 1, Math.floor(Math.min(0.97, pv.liquidCover) * n))];
  const iceLat = 1 - Math.min(0.95, pv.iceCover * 1.1 + Math.max(0, -pv.temperature) / 120) + heat * 1.2; // 生まれたての熱い星には氷がない
  const green = Math.min(1, pv.plant * 1.4), hot = pv.temperature > 45;
  art.cth = art.cs[Math.floor((1 - Math.min(0.55, pv.humidity * 0.65)) * (n - 1))];
  const sea = [hsl(seaH, 62, 20), hsl(seaH, 58, 28), hsl(seaH - 10, 55, 40)];
  const gH = landH + (mystic ? -110 : 85) * green * (hot ? 0.3 : 1);
  const land = [hsl(landH + 25, 32, 60), hsl(gH, 34 + 14 * green, 40 - 4 * green), hsl(gH - 10 * green, 26 + 8 * green, 33), hsl(landH, 14, 44), hsl(landH, 8, 70)];
  const ice = [[234, 240, 250], [206, 218, 238]];
  for (let v = 0; v < MH; v++) for (let u = 0; u < MW; u++) {
    const i = v * MW + u, h = art.h[i], lat = Math.abs((v + 0.5) / MH - 0.5) * 2;
    let c, bump = 0, spec = 0;
    if (h < sl) { // 海：深さで3段
      const dep = sl - h;
      c = dep < 0.018 ? sea[2] : dep < 0.06 ? sea[1] : sea[0]; spec = 2;
    } else { // 陸：高さで5段（浜・低地・高地・岩・いただき）
      // 衝突と火山（rugged）で、高い所がふえる（山がけわしく）
      const e = Math.min(1, ((h - Math.max(0, sl)) / (1 - Math.max(0, sl))) * (1 + (pv.rugged || 0) * 0.6));
      c = sl >= 0 && e < 0.045 ? land[0] : e < 0.28 ? land[1] : e < 0.55 ? land[2] : e < 0.8 ? land[3] : land[4];
      if (lat > 0.55) c = mix(c, land[3], (lat - 0.55) * 1.2); // 寒い所は緑がうすい
      bump = e;
      if (civLights > 0 && e < 0.4 && art.k[i] > 0.62 - civLights * 0.03) art.city[i] = 1; else art.city[i] = 0;
    }
    if (lat > iceLat + (h - 0.5) * 0.25) { c = art.k[i] > 0.5 ? ice[0] : ice[1]; spec = 1; bump = h * 0.6; art.city[i] = 0; }
    if (h < sl) art.city[i] = 0;
    art.col[i * 3] = c[0]; art.col[i * 3 + 1] = c[1]; art.col[i * 3 + 2] = c[2];
    art.bump[i] = bump; art.spec[i] = spec;
  }
}

// 半径 R の球の、ドットごとの面の向き・経度・緯度（R と傾きが変わった時だけ）
function geometry(art, R) {
  if (art.geoR === R) return art.geo;
  const S = 2 * R + 1, n = S * S, g = { S, inside: new Uint8Array(n), nx: new Float32Array(n), ny: new Float32Array(n), nz: new Float32Array(n),
    u: new Float32Array(n), v: new Uint16Array(n), ex: new Float32Array(n), ey: new Float32Array(n), ez: new Float32Array(n), sx: new Float32Array(n), sy: new Float32Array(n), sz: new Float32Array(n), d: new Float32Array(n) };
  const ca = Math.cos(art.tilt), sa = Math.sin(art.tilt);
  for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
    const i = (y + R) * S + (x + R), d = Math.sqrt(x * x + y * y) / (R + 0.5);
    if (d > 1) continue;
    const nx = x / (R + 0.5), ny = y / (R + 0.5), nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
    // 自転の軸を傾ける（画面の向きはそのまま、地図を読む向きだけ回す）
    const ax = nx * ca + ny * sa, ay = -nx * sa + ny * ca;
    const lon = Math.atan2(ax, nz), lat = Math.asin(Math.max(-1, Math.min(1, ay))), c = Math.max(0.05, Math.cos(lat));
    g.inside[i] = 1; g.nx[i] = nx; g.ny[i] = ny; g.nz[i] = nz; g.d[i] = d;
    g.u[i] = lon / (Math.PI * 2); g.v[i] = Math.min(MH - 1, Math.floor((lat / Math.PI + 0.5) * MH));
    // 東と南の向き（傾けた軸から画面の向きへもどす）
    const eax = Math.cos(lon), eaz = -Math.sin(lon), sax = -Math.sin(lon) * Math.sin(lat), say = c, saz = -Math.cos(lon) * Math.sin(lat);
    g.ex[i] = eax * ca; g.ey[i] = eax * sa; g.ez[i] = eaz; g.sx[i] = sax * ca - say * sa; g.sy[i] = sax * sa + say * ca; g.sz[i] = saz;
  }
  art.geoR = R; art.geo = g;
  return g;
}

// 惑星を描く。buf の (cx, cy) がまんなか。L は太陽の向き（正規化）。t は秒。
// opts：civLights（町の数）・heat（生まれたての熱 0..1）。もどり値：光の層で使う町あかりの場所と、ふちの色
export function drawPlanet(buf, pv, art, cx, cy, R, t, L, opts = {}) {
  const civLights = opts.civLights || 0, heat = opts.heat || 0;
  paintMap(art, pv, civLights, heat);
  const g = geometry(art, R), S = g.S, d = buf.d, W = buf.W, H = buf.H;
  const rot = t * 0.006, crot = t * 0.0095, rim = rimColor(pv), air = pv.pressure > 0.1;
  const hx = L[0], hy = L[1], hz = L[2] + 1, hl = Math.hypot(hx, hy, hz), Hx = hx / hl, Hy = hy / hl, Hz = hz / hl;
  const lights = [], warm = pv.pressure > 0.2;
  for (let yy = 0; yy < S; yy++) {
    const Y = cy - R + yy;
    if (Y < 0 || Y >= H) continue;
    for (let xx = 0; xx < S; xx++) {
      const i = yy * S + xx;
      if (!g.inside[i]) continue;
      const X = cx - R + xx;
      if (X < 0 || X >= W) continue;
      let u = g.u[i] + rot; u -= Math.floor(u);
      const mu = Math.floor(u * MW) % MW, mv = g.v[i], m = mv * MW + mu;
      // 面の向き：高さの傾きで少し曲げる（陸だけ）
      let nx = g.nx[i], ny = g.ny[i], nz = g.nz[i];
      const b = art.bump[m];
      if (b > 0) {
        const bu = art.bump[mv * MW + ((mu + 1) % MW)] - b, bv = art.bump[Math.min(MH - 1, mv + 1) * MW + mu] - b, k = 1.6 * (1 + (pv.rugged || 0));
        nx -= k * (bu * g.ex[i] + bv * g.sx[i]); ny -= k * (bu * g.ey[i] + bv * g.sy[i]); nz -= k * (bu * g.ez[i] + bv * g.sz[i]);
        const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
      }
      const dif = nx * L[0] + ny * L[1] + nz * L[2], q = dif + dither(X, Y) * 0.2;
      // 明るさの段（夜・夕方・かげ・ひなた・いちばん明るい）
      const lv = q < -0.08 ? 0 : q < 0.12 ? 1 : q < 0.38 ? 2 : q < 0.7 ? 3 : 4;
      let r = art.col[m * 3], gg = art.col[m * 3 + 1], bb = art.col[m * 3 + 2];
      // 雲と雲の影
      let cu = u + crot - rot; cu -= Math.floor(cu);
      const cm = mv * MW + (Math.floor(cu * MW) % MW), cv = art.c[cm] - art.cth;
      const cloud = cv > 0.02 || (cv > 0 && (X + Y) & 1);
      if (cloud) { if (cv > 0.06) { r = 246; gg = 248; bb = 255; } else { r = 206; gg = 214; bb = 234; } } // 厚い雲・うすい雲
      else {
        const su = (Math.floor((cu - 0.01 + 1) * MW) % MW), sv = Math.max(0, mv - 1);
        if (art.c[sv * MW + su] - art.cth > 0.02) { r *= 0.62; gg *= 0.64; bb *= 0.7; }
      }
      // 光を当てる
      const f = [0.12, 0.4, 0.68, 0.92, 1.08][lv];
      if (lv === 0) { r = r * f * 0.8; gg = gg * f * 0.9; bb = bb * f * 1.3 + 6; }
      else if (lv === 1 && warm) { r = r * f * 1.16; gg = gg * f * 0.92; bb = bb * f * 0.82; }
      else { r *= f; gg *= f; bb *= f; }
      // つや：海は太陽が映る所が光る（氷は少し）
      if (!cloud && art.spec[m] && dif > 0) {
        // 小さな芯（まぶしい）と、そのまわりのきらきら（網の目でまばらに）
        let p = Math.max(0, g.nx[i] * Hx + g.ny[i] * Hy + g.nz[i] * Hz); p *= p; p *= p; p *= p; p *= p; p *= p; // p^32
        const k = art.spec[m] === 2 ? 1 : 0.4, core = p * p * p * p * k, halo = p * k, dd = dither(X, Y);
        if (core + dd * 0.12 > 0.5) { r = r * 0.3 + 255 * 0.7; gg = gg * 0.3 + 246 * 0.7; bb = bb * 0.3 + 228 * 0.7; }
        else if (halo + dd * 0.5 > 0.42) { r += 38; gg += 40; bb += 34; }
      }
      // 夜がわの町あかり
      if (lv <= 1 && !cloud && art.city[m]) { r = 255; gg = 206; bb = 120; if ((mu + mv) % 3 === 0 && lights.length < 60) lights.push([X, Y]); }
      // 生まれたての星：溶岩のすじが光る
      if (heat > 0) {
        r *= 1 - heat * 0.55; gg *= 1 - heat * 0.6; bb *= 1 - heat * 0.6;
        // 割れ目は冷えるほど細く。まんなかは黄色く明るく、ふちは赤い（2色を網の目でまぜる）
        const dk = Math.abs(art.k[m] - 0.5), band = 0.042 * heat + 0.008;
        if (dk < band) {
          const core = dk < band * (0.42 + dither(X, Y) * 0.16);
          r = 255; gg = core ? 206 + 30 * heat : 104 + 50 * heat; bb = core ? 96 : 44;
          if ((mu + mv) % 4 === 0 && lights.length < 60) lights.push([X, Y, 1]);
        }
      }
      // 空気のふち：ひなたがわが明るく光る
      if (air && g.d[i] > 1 - 1.8 / R) {
        const side = -(g.nx[i] * L[0] + g.ny[i] * L[1]) < 0 ? 1 : 0.35;
        const a = (g.d[i] > 1 - 0.9 / R ? 0.6 : 0.32) * side;
        r += (rim[0] - r) * a; gg += (rim[1] - gg) * a; bb += (rim[2] - bb) * a;
      }
      const o = (Y * W + X) * 4;
      d[o] = r; d[o + 1] = gg; d[o + 2] = bb; d[o + 3] = 255;
    }
  }
  // 外がわ1ドット：ひなたがわだけ、空気がうっすら光る
  if (air) {
    const L2 = Math.hypot(L[0], L[1]) || 1;
    for (let a = 0; a < Math.PI * 2; a += 0.5 / R) {
      const ox = Math.cos(a), oy = Math.sin(a), lit = -(ox * L[0] + oy * L[1]) / L2;
      if (lit < -0.2) continue;
      const X = Math.round(cx + ox * (R + 1)), Y = Math.round(cy + oy * (R + 1));
      if (X < 0 || Y < 0 || X >= W || Y >= H || ((X + Y) & 1 && lit < 0.4)) continue;
      const o = (Y * W + X) * 4, k = 0.25 + 0.35 * Math.max(0, lit);
      d[o] += (rim[0] - d[o]) * k; d[o + 1] += (rim[1] - d[o + 1]) * k; d[o + 2] += (rim[2] - d[o + 2]) * k;
    }
  }
  return { lights, rim, air };
}

// 小さな球（月・星屑のかたまり）：色の関数 col(u, v) と、L の光で段に塗る
export function drawBall(buf, cx, cy, r, L, col, emit = 0) {
  const d = buf.d, W = buf.W, H = buf.H;
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
    const nx = x / (r + 0.5), ny = y / (r + 0.5), dd = nx * nx + ny * ny;
    if (dd > 1) continue;
    const X = Math.round(cx) + x, Y = Math.round(cy) + y;
    if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
    const nz = Math.sqrt(1 - dd), q = nx * L[0] + ny * L[1] + nz * L[2] + dither(X, Y) * 0.22;
    const f = q < -0.05 ? 0.16 : q < 0.25 ? 0.45 : q < 0.6 ? 0.78 : 1.05;
    const c = typeof col === "function" ? col(nx, ny) : col, e = emit;
    const o = (Y * W + X) * 4;
    d[o] = c[0] * f + e * 255; d[o + 1] = c[1] * f + e * 190; d[o + 2] = c[2] * f * (f < 0.2 ? 1.4 : 1) + e * 120; d[o + 3] = 255;
  }
}
