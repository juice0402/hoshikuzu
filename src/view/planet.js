// 宇宙から見た惑星（コードのドット絵）。光を1ドットずつ当てる：
//   表面の地図（経度×緯度）＝ 色・高さ・つや・町あかり を、惑星の状態が変わったときだけ作る
//   毎回：球の面の向き＋高さの傾きで面を少し曲げる → 太陽の向きで明るさを段に（境目は網の目でまぜる）
//         → 海と氷のつや → 雲と雲の影 → 夜がわの町あかり → 生まれたての星の溶岩 → 空気のふち
// 色の数をしぼって段で塗るので、なめらかすぎずドット絵のまま。にじむ光は space.js の光の層で足す
import { makeRng } from '../core/rng.js';
import { hsl, mix } from './pixels.js';
import { planetLook, rareShown, regionsOf, climateAt, seaLevel, MW, MH } from './look.js';
import { BIOMES, pickBiome } from './land/biome.js';

// 表面の地図（経度×緯度）は MW×MH（look.js）
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => v / 16 - 0.47);
export const dither = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];

// なめらかな乱数（宇宙と地上としくみで同じ物・src/core/noise.js）
export { makeNoise } from '../core/noise.js';
import { makeNoise } from '../core/noise.js';

// 色相を円の上でまぜる（b がなければ a のまま）
export const hueMix = (a, b, t) => (b == null ? a : a + ((((b - a) % 360) + 540) % 360 - 180) * t);
export function rimColor(pv) {
  if (pv.pressure < 0.1) return [70, 70, 84];
  return pv.o2ratio > 0.15 ? [120, 180, 255] : pv.co2 > 0.5 ? [255, 168, 104] : [196, 160, 240];
}

// 惑星ごとの絵の材料（seed で決まる。傾き・地形・雲・町）
export function makePlanetArt(seed) { const it = makePlanetArtSteps(seed); let r; do r = it.next(); while (!r.done); return r.value; }
export function* makePlanetArtSteps(seed) { // 8行ごとに一休み（くだける星の間に前もって作る）
  const r = makeRng('planet-art', seed);
  const art = { lookKey: seed, tilt: r.range(-0.42, 0.42), hN: makeNoise(`${seed}:h`, 5), cN: makeNoise(`${seed}:c`, 4), kN: makeNoise(`${seed}:k`, 3), key: '', geoR: -1 };
  const n = MW * MH;
  art.c = new Float32Array(n); art.k = new Float32Array(n);
  for (let v = 0; v < MH; v++) for (let u = 0; u < MW; u++) {
    if (u === 0 && (v & 7) === 7) yield;
    const i = v * MW + u, uu = (u + 0.5) / MW, vv = (v + 0.5) / MH;
    art.c[i] = art.cN(uu, 0.15 + vv * 0.7) * 0.5 + art.cN((uu * 3) % 1, vv) * 0.3 + art.hN((uu * 5) % 1, vv) * 0.2; // 雲は横に流れる帯＋ちぎれ雲
    art.k[i] = art.kN(uu, vv);
  }
  yield; art.cs = Float32Array.from(art.c).sort();
  art.col = new Uint8ClampedArray(n * 3); art.bump = new Float32Array(n); art.spec = new Uint8Array(n); art.city = new Uint8Array(n); art.glow = new Uint8Array(n);
  return art;
}

// 表面の地図をぬりなおす（状態が少し変わった時だけ）
// 景色の地図5枚（look.js）から1ドットずつ：高さで海か陸か → 気温×湿り気でバイオーム（地上と同じ表）→ 星ごとの色の組み合わせで色
function paintMap(art, pv, civLights, heat) { const it = paintMapSteps(art, pv, civLights, heat); while (!it.next().done); }
// くだける星の間に前もって（8行ごとに一休み）：表面の地図と球の形
export function* warmPlanetSteps(art, pv, R, opts = {}) { yield* paintMapSteps(art, pv, opts.civLights || 0, opts.heat || 0); yield* geometrySteps(art, R); }
function* paintMapSteps(art, pv, civLights, heat) {
  const look = planetLook(pv, art.lookKey), M = look.maps, C = look.colors, reg = regionsOf(pv), rare = rareShown(look, pv);
  const key = `${look.mk}|${Math.round(heat * 5)}|${Math.round(pv.liquidCover * 40)}|${Math.round(pv.iceCover * 40)}|${Math.round(pv.plant * 20)}|${Math.round(pv.temperature / 6)}|${Math.round(pv.humidity * 20)}|${civLights}|${Math.round((pv.rugged || 0) * 10)}|${[reg.tP, reg.tT, reg.tE].map((t) => Math.round(t / 6))}|${[reg.pP, reg.pT, reg.pE].map((p) => Math.round(p * 10))}|${rare}`;
  if (key === art.key) return;
  art.key = null; // ぬっている途中
  const n = MW * MH, sl = seaLevel(look, pv), s0 = Math.max(0, sl), rug = pv.rugged || 0;
  const iceLat = 1 - Math.min(0.95, pv.iceCover * 1.1 + Math.max(0, -pv.temperature) / 120) + heat * 1.2; // 生まれたての熱い星には氷がない
  art.cth = art.cs[Math.floor((1 - Math.min(0.55, pv.humidity * 0.65)) * (n - 1))];
  const sea = [hsl(C.sea, 62 * C.satK, 20), hsl(C.sea, 58 * C.satK, 28), hsl(C.sea - 10, 55 * C.satK, 40)];
  const ice = [[234, 240, 250], [206, 218, 238]], cols = new Map();
  // バイオームごとの色（植物の量を5段に）：浜・低地・高地・岩・いただき
  const shades = (bi, vq) => {
    const k = `${bi}|${vq}`;
    if (cols.has(k)) return cols.get(k);
    const B = BIOMES[bi], veg = vq / 4;
    let soil = mix(C.soil, C.sand, (B.dry ?? 0) * 0.6);
    if (B.ash) soil = mix(soil, [62, 54, 52], 0.65);
    const gH = C.grass + (B.hue ?? 0), g1 = hsl(gH, (34 + 14 * veg + B.sat) * C.satK, 40 - 4 * veg + B.light * 0.5), g2 = hsl(gH - 10, (26 + 8 * veg + B.sat) * C.satK, 32 + B.light * 0.4);
    let s = [C.sand, mix(soil, g1, Math.min(1, veg * 1.3)), mix(mix(soil, C.stone, 0.3), g2, Math.min(1, veg * 1.1)), C.stone, C.peak];
    if (B.snow) s = s.map((c, j) => (j ? mix(c, ice[0], B.snow * (j > 2 ? 1 : 0.8)) : c));
    if (B.crystals) s = s.map((c, j) => (j === 1 || j === 2 ? mix(c, C.glowCol, 0.3) : c));
    cols.set(k, s);
    return s;
  };
  const [su, sv] = [look.spot % MW, Math.floor(look.spot / MW)], capC = hsl(C.capH, 62, 50), lakeC = mix(sea[1], C.glowCol, 0.45);
  for (let v = 0; v < MH; v++) for (let u = 0; u < MW; u++) {
    if (u === 0 && (v & 3) === 3) yield;
    const i = v * MW + u, h = M.elev[i], lat = Math.abs((v + 0.5) / MH - 0.5) * 2;
    let c, bump = 0, spec = 0, glow = 0;
    art.city[i] = 0;
    if (h < sl) { // 海：深さで3段
      const dep = sl - h;
      c = dep < 0.018 ? sea[2] : dep < 0.06 ? sea[1] : sea[0]; spec = 2;
    } else { // 陸：高さ（平らな所ほどなだらか・衝突と火山 rugged でけわしく）で5段
      const e = Math.min(1, ((h - s0) / (1 - s0)) * (1 + rug * 0.6) * (0.6 + 0.8 * (1 - M.ero[i])));
      const w = climateAt(look, pv, reg, i, e), bi = pickBiome(w.T, w.hum, w.plant, pv.temperature, C.mystic && w.weird > 0.45);
      const S = shades(bi, Math.round(Math.min(1, w.plant * 1.4 * BIOMES[bi].veg) * 4));
      c = sl >= 0 && e < 0.045 ? S[0] : e < 0.28 ? S[1] : e < 0.55 ? S[2] : e < 0.8 ? S[3] : S[4];
      if (BIOMES[bi].crystals && art.k[i] > 0.6) spec = 1; // 結晶がきらっと
      bump = e;
      if (civLights > 0 && e < 0.4 && art.k[i] > 0.62 - civLights * 0.03) art.city[i] = 1;
    }
    if (lat > iceLat + (h - 0.5) * 0.25) { c = art.k[i] > 0.5 ? ice[0] : ice[1]; spec = 1; bump = h * 0.6; art.city[i] = 0; }
    // めったに出ない地形（できあがった星だけ）：窓から見る場所のまわり
    if (rare) {
      let du = Math.abs(u - su); du = Math.min(du, MW - du);
      const d = Math.hypot(du, v - sv) + (art.k[i] - 0.5) * 3;
      if (d < 6) {
        if (rare === 'crystalForest') { c = mix(c, C.glowCol, (u + v) & 1 ? 0.6 : 0.35); spec = 1; glow = d < 3.5 && (u * 7 + v * 3) % 5 === 0 ? 1 : 0; }
        else if (rare === 'mushroomValley') { c = (u * 3 + v * 5) % 4 === 0 ? capC : mix(c, [40, 34, 44], 0.35); glow = (u * 5 + v) % 9 === 0 ? 1 : 0; bump = Math.max(bump, d > 3 ? 0.5 : 0.1); }
        else if (rare === 'floatRocks') { c = mix(c, C.stone, 0.5); if ((u + v * 2) % 3 === 0) c = mix(c, [24, 22, 30], 0.5); bump = Math.max(bump, 0.6); }
        else if (rare === 'glowLake' && d < 3.2) { c = lakeC; spec = 2; bump = 0; glow = (u + v) % 3 === 0 ? 1 : 0; art.city[i] = 0; }
      }
    }
    if (h < sl) art.city[i] = 0;
    art.col[i * 3] = c[0]; art.col[i * 3 + 1] = c[1]; art.col[i * 3 + 2] = c[2];
    art.bump[i] = bump; art.spec[i] = spec; art.glow[i] = glow;
  }
  art.glowRGB = `${C.glowCol.join(',')}`; art.glowC = mix(C.glowCol, [255, 255, 255], 0.35);
  art.key = key;
}

// 半径 R の球の、ドットごとの面の向き・経度・緯度（R と傾きが変わった時だけ）
function geometry(art, R) { const it = geometrySteps(art, R); let r; do r = it.next(); while (!r.done); return r.value; }
function* geometrySteps(art, R) {
  if (art.geoR === R) return art.geo;
  const S = 2 * R + 1, n = S * S, g = { S, inside: new Uint8Array(n), nx: new Float32Array(n), ny: new Float32Array(n), nz: new Float32Array(n),
    u: new Float32Array(n), v: new Uint16Array(n), ex: new Float32Array(n), ey: new Float32Array(n), ez: new Float32Array(n), sx: new Float32Array(n), sy: new Float32Array(n), sz: new Float32Array(n), d: new Float32Array(n) };
  const ca = Math.cos(art.tilt), sa = Math.sin(art.tilt);
  for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
    if (x === -R && (y & 15) === 15) yield;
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
      if (lv <= 1 && !cloud && art.city[m]) { const cc = opts.cityRGB || [255, 206, 120]; [r, gg, bb] = cc; if ((mu + mv) % 3 === 0 && lights.length < 60) lights.push(opts.cityRGB ? [X, Y, cc.join(',')] : [X, Y]); } // 町あかりは、エネルギーの道の色
      // めったに出ない地形の光（結晶・キノコ・光る湖）は夜がわで光る
      else if (lv <= 1 && !cloud && art.glow[m]) { [r, gg, bb] = art.glowC; if ((mu + mv) % 2 === 0 && lights.length < 60) lights.push([X, Y, art.glowRGB]); }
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
// 色の関数の色は、関数と大きさ r ごとにとっておく（12/9：月の模様〈なめらかな乱数〉を毎こま全部のドットで計算して重かった。色は同じ）
const ballCols = new WeakMap();
function ballColors(col, r) {
  let m = ballCols.get(col);
  if (!m) { m = new Map(); ballCols.set(col, m); }
  let a = m.get(r);
  if (!a) {
    const S = 2 * r + 1; a = new Array(S * S);
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) { const nx = x / (r + 0.5), ny = y / (r + 0.5); if (nx * nx + ny * ny <= 1) a[(y + r) * S + x + r] = col(nx, ny); }
    if (m.size > 24) m.clear();
    m.set(r, a);
  }
  return a;
}
export function drawBall(buf, cx, cy, r, L, col, emit = 0) {
  const d = buf.d, W = buf.W, H = buf.H, fn = typeof col === "function", cs = fn ? ballColors(col, r) : null, S = 2 * r + 1;
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
    const nx = x / (r + 0.5), ny = y / (r + 0.5), dd = nx * nx + ny * ny;
    if (dd > 1) continue;
    const X = Math.round(cx) + x, Y = Math.round(cy) + y;
    if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
    const nz = Math.sqrt(1 - dd), q = nx * L[0] + ny * L[1] + nz * L[2] + dither(X, Y) * 0.22;
    const f = q < -0.05 ? 0.16 : q < 0.25 ? 0.45 : q < 0.6 ? 0.78 : 1.05;
    const c = fn ? cs[(y + r) * S + x + r] : col, e = emit;
    const o = (Y * W + X) * 4;
    d[o] = c[0] * f + e * 255; d[o + 1] = c[1] * f + e * 190; d[o + 2] = c[2] * f * (f < 0.2 ? 1.4 : 1) + e * 120; d[o + 3] = 255;
  }
}
