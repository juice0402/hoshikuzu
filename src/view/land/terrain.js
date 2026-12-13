// 地形と地面。とっておく2段：
//   1. buildLand（設計図が変わった時だけ）：遠い山・近い丘・地面・水・氷・岸。ドットごとに 種類・地の色・面の向き・遠さ
//   2. lightLand（時間が少し進むたび）：地の色 ×（まわりの光＋日ざし×面の向き）を段に → 遠いほど空の色にかすむ
import { makeRng } from '../../core/rng.js';
import { makeNoise, dither } from '../planet.js';
import { mix } from '../pixels.js';
import { skyColor } from './sky.js';
import { makeNoise2 } from './noise.js';

export const K = { SKY: 1, FAR: 2, MID: 3, GROUND: 4, WATER: 5, ICE: 6 };
const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const hashF = (x, y) => { const h = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return h - Math.floor(h); };
const quantile = (vals, f) => { const s = Float32Array.from(vals).sort(); return s[Math.min(s.length - 1, Math.max(0, Math.floor(f * s.length)))]; };
// 12/13 山と丘の面の向き：1列ずつの高さの差（丸めた整数の差）だと、列ごとに明るさがとんで「たてじまの壁」に見えた
// → まるめる前の高さを左右 r 列でならしてから、その傾き（右へ上がると＋・ドット/ドット）。山ごとに 左の面・右の面が まとまって見える
function slopeOf(h, r) {
  const n = h.length, s = new Float32Array(n), o = new Float32Array(n);
  for (let x = 0; x < n; x++) { let a = 0, c = 0; for (let k = -r; k <= r; k++) { const q = x + k; if (q >= 0 && q < n) { a += h[q]; c++; } } s[x] = a / c; }
  for (let x = 0; x < n; x++) { const a = Math.max(0, x - r), b = Math.min(n - 1, x + r); o[x] = b > a ? (s[b] - s[a]) / (b - a) : 0; }
  return o;
}
// 傾き → 面の向き（−1 左を向く〜＋1 右を向く）。ゆるい所は弱く、山のはっきりした面は しっかり明るい・暗いに分かれる
const faceOf = (s, k) => { const f = cl(-s * k, -1, 1); return Math.sign(f) * Math.abs(f) ** 0.6; };

// 12/9 夜：作るのは少しずつ（buildLandSteps は何行かごとに一休み＝scene.js が1こま数ms ずつ進めて、できたら入れかえる。スマホで1こまの山を出さない）
export function buildLand(model, W, H) { const it = buildLandSteps(model, W, H); for (;;) { const r = it.next(); if (r.done) return r.value; } }
export function* buildLandSteps(model, W, H) {
  const HZ = Math.round(H * 0.5), n = W * H, T = model.terrain, G = model.ground, Wt = model.water;
  const g = { W, H, HZ, blades: [], key: `${model.key}|${W}x${H}`, mask: new Uint8Array(n), alb: new Uint8ClampedArray(n * 3), face: new Float32Array(n), far: new Float32Array(n), edge: new Uint8Array(n), z: new Float32Array(n), emit: [], water: [], cls: new Uint8Array(n), rank: new Uint8Array(n) }; // cls・rank：季節（season.js）が色をぬりなおす所の種類と順（雪のつもる順・岸からの近さ）
  const nt = makeNoise(model.fixed.terrainSeed, 5), ns = makeNoise(`${model.fixed.terrainSeed}:s`, 2), nd = makeNoise(`${model.fixed.terrainSeed}:d`, 4);
  const nw = makeNoise2(model.fixed.waterSeed, 4), nv = makeNoise2(`${model.fixed.floraSeed}:g`, 4), nvF = makeNoise2(`${model.fixed.floraSeed}:g`, 2), n2 = makeNoise2(`${model.fixed.terrainSeed}:d2`, 3);
  const wrap = (u) => u - Math.floor(u);
  // ---- 山と丘の高さ（1列ずつ）----
  const farH = new Float32Array(W), midH = new Float32Array(W);
  for (let x = 0; x < W; x++) {
    const u = x / W;
    if (T.style === 'range') { const rid = 1 - Math.abs(2 * nt(wrap(u * 0.55 + 0.1), 0.3) - 1); farH[x] = 0.22 + 0.78 * (0.62 * rid ** 1.7 + 0.38 * nt(wrap(u * 1.6 + 0.4), 0.7)); }
    else if (T.style === 'dome') farH[x] = 0.18 + 0.82 * ns(wrap(u * 0.45), 0.3) ** 1.4;
    else if (T.style === 'valley') { const a = Math.abs(2 * u - 1); farH[x] = 0.08 + 0.92 * a ** 1.1 * (0.62 + 0.38 * nt(wrap(u * 2.4), 0.5)) + 0.12 * (nd(wrap(u * 5), 0.3) - 0.5); } // 巨大キノコの谷：両がわが高いごつごつのがけ
    else farH[x] = 0.14 + 0.32 * ns(wrap(u * 0.6), 0.3);
    midH[x] = T.style === 'valley' ? 0.1 + 0.9 * Math.abs(2 * u - 1) ** 1.6 * (0.6 + 0.4 * ns(wrap(u * 1.3 + 0.3), 0.6)) : 0.25 + 0.75 * ns(wrap(u * 0.9 + 0.3), 0.6) ** 1.2;
  }
  if (T.style === 'spire') { // ふしぎな石の星：とがった結晶の塔（結晶の森はもっと多く）
    const r = makeRng('land-spire', model.fixed.terrainSeed);
    for (let k = model.rare === 'crystalForest' ? r.int(9, 13) : r.int(4, 7); k > 0; k--) {
      const cx = r.int(0, W - 1), w = r.int(2, 6), h = r.range(0.55, 1.05);
      for (let x = cx - w; x <= cx + w; x++) if (x >= 0 && x < W) farH[x] = Math.max(farH[x], h * (1 - Math.abs(x - cx) / (w + 1)));
    }
  }
  const farTop = Int16Array.from(farH, (h) => HZ - 1 - Math.round(H * 0.2 * T.relief * h));
  const midTop = Int16Array.from(midH, (h) => HZ + 1 - Math.round(H * 0.065 * T.relief * (T.hills ?? 1) * h)); // 平らな所ほど丘が低い
  g.farTop = farTop; g.midTop = midTop;
  // 面の向きの もと（12/13）：遠い山は いただき近くは小さな起伏・ふもとほど大きな山の形の傾き。近い丘は少しならすだけ
  //   下へいくほど広くならす（いただきの小さな峰 → ふもとの大きな山の形）＝尾根のさかいが下へ ななめに つながる
  const farPx = Float32Array.from(farH, (h) => H * 0.2 * T.relief * h), FR = [2, 3, 5, 8, 12, 18], farS = FR.map((r) => slopeOf(farPx, r));
  const farSlope = (x, d) => { const r = 2 + d * 0.45; let k = 0; while (k < FR.length - 2 && FR[k + 1] < r) k++; const f = cl((r - FR[k]) / (FR[k + 1] - FR[k])); return farS[k][x] + (farS[k + 1][x] - farS[k][x]) * f; };
  const midS = slopeOf(Float32Array.from(midH, (h) => H * 0.065 * T.relief * (T.hills ?? 1) * h), 2);
  // ---- 地面の草と水のしきい（量に合わせて、ちょうどその割合になる高さ）----
  const NG = Math.max(0, H - HZ - 2) * W, gv = new Float32Array(NG), wv = new Float32Array(NG); // 数の配列（push の山で GC を出さない）
  let gp = 0;
  // 地面の上の位置（遠近法）：X は横、D は奥行き（手前 1・地平に近いほど大きい）。奥ほど模様が細かく見える
  const groundUV = (x, y) => { const z = (y - HZ) / (H - HZ), D = 1 / (z * 0.94 + 0.06); return [z, ((x - W / 2) / W) * D * 2.2, D]; };
  // 重いループは ふつうの関数にして、行のまとまりごとに一休み（ジェネレーターの中で回すと遅くなる）
  const noiseRows = (y0, y1) => { for (let y = y0; y < y1; y++) for (let x = 0; x < W; x++) {
    const [z, X, D] = groundUV(x, y);
    gv[gp] = D > 5 ? nvF(X * 1.1, D * 2.6) : nv(X * 1.1, D * 2.6); // 遠くは細かい模様をはぶく
    wv[gp++] = nw(X * 0.7 + 3, D * 1.7) + (x / W - 0.5) * 0.3 - z * 0.38 + (z > 0.86 ? -0.3 : 0);
  } };
  for (let y = HZ + 2; y < H; y += 8) { yield; noiseRows(y, Math.min(H, y + 8)); }
  yield;
  const gTh = quantile(gv, G.vegNear);
  yield;
  const wTh = Wt.cover > 0.01 ? quantile(wv, 1 - Wt.cover) : Infinity;
  yield;
  const snowTh = T.snowNear > 0 ? quantile(gv, 1 - T.snowNear) : Infinity;
  yield;
  let gi = 0;
  const put = (i, c) => { g.alb[i * 3] = c[0]; g.alb[i * 3 + 1] = c[1]; g.alb[i * 3 + 2] = c[2]; };
  const mainRows = (y0, y1) => { for (let y = y0; y < y1; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, ft = farTop[x], mt = midTop[x];
    if (y < ft && y < mt) { g.mask[i] = K.SKY; continue; }
    if (y < mt) { // 遠い山
      const into = (y - ft) / Math.max(1, HZ - ft);
      // 面の向き（12/13）：ならした傾き（いただき近く→ふもとほど大きな形）。尾根のさかいは 下へいくほど少し左右にゆれる（谷すじ）
      const xs = Math.max(0, Math.min(W - 1, x + Math.round((nd(wrap(x * 0.031 + 0.21), 0.15 + into * 0.5) - 0.5) * (3 + 8 * into))));
      const sl = faceOf(farSlope(xs, y - ft), 2.4);
      const str = nd(wrap(x * 0.019 + y * 0.006), (y / H) * 0.6) - 0.5; // 岩の層（ななめのすじ）
      let c = mix(T.far, model.ground.grass, G.vegFar * 0.45 * into ** 0.8).map((v) => v * (0.9 + str * 0.2));
      if (T.snowFar > 0 && into < T.snowFar * 0.45 + str * 0.35 - 0.04) c = mix(G.snow, [196, 210, 234], cl(sl) * 0.8); // 雪は山のいただきだけ（光は左上：右を向く面は青いかげ）
      if (T.style === 'spire' && into < 0.5 && farH[x] > 0.5) c = mix(c, T.crystal ?? [190, 160, 240], 0.45);
      g.cls[i] = 1; g.rank[i] = Math.round(cl(into) * 255);
      g.mask[i] = K.FAR; put(i, c); g.face[i] = sl * (1 - into * 0.5); g.far[i] = 0.62; g.edge[i] = y === ft ? 1 : 0; g.z[i] = 0;
      continue;
    }
    if (y <= HZ + 1) { // 近い丘
      const into = (y - mt) / Math.max(1, HZ + 2 - mt), sl = faceOf(midS[x], 2.4); // 12/13：ならした傾き（たてじまにしない）
      const pv = nd(wrap(x * 0.05 + 0.3 + into * 0.04), 0.4 + into * 0.5); // 草と土のまだら（12/13：たての四角いすじにならないよう、上下にもまだらに）
      let c = pv < 0.35 + G.vegFar * 0.4 ? mix(G.grass, G.soil, 0.25) : G.soil;
      if (G.vegFar > 0.25 && nv(x * 0.11, (y - mt) * 0.32 + x * 0.013) + (dither(x, y) * 0.06) > 0.6 - G.vegFar * 0.15) c = G.grassLo; // 遠くの林（たてのすじにならないよう、丸いかたまりに）
      g.cls[i] = c === G.soil ? 3 : 2; g.rank[i] = Math.round(cl(into) * 255);
      if (T.snowNear > 0 && into < T.snowNear) { c = G.snow; g.cls[i] = 8; }
      g.mask[i] = K.MID; put(i, c); g.face[i] = sl; g.far[i] = 0.36; g.edge[i] = y === mt ? 1 : 0; g.z[i] = 0.02;
      continue;
    }
    // 地面（奥ほど細かく、手前ほどあらく）
    const [z, X, D] = groundUV(x, y), veg = gv[gi], wat = wv[gi]; gi++;
    g.z[i] = z; g.far[i] = (1 - z) ** 1.7 * 0.4;
    if (wat > wTh) {
      g.cls[i] = Wt.frozen > 0.45 ? 11 : 10;
      if (Wt.frozen > 0.45) { g.mask[i] = K.ICE; put(i, Math.abs(n2(X * 5, D * 12) - 0.5) < 0.02 ? [170, 192, 222] : [206, 222, 242]); }
      else { g.mask[i] = K.WATER; put(i, Wt.col); g.water.push(i); }
      continue;
    }
    g.mask[i] = K.GROUND; g.cls[i] = veg < gTh ? 4 : 6; g.rank[i] = Math.round(cl(veg) * 255);
    const fleck = dither(x, y) + (nd(wrap(x * 0.31), y / H) - 0.5) * 1.4;
    let c = veg < gTh ? (n2(X * 3.5, D * 8) + fleck * 0.06 > 0.5 ? G.grass : G.grassLo) : mix(G.soil, [0, 0, 0], fleck > 0.35 ? 0.12 : 0);
    if (veg < gTh && z > 0.45 && Math.sin(x * 12.9898 + Math.floor(y / 2) * 78.233) * 43758.5 % 1 > 0.82) c = mix(c, [255, 255, 255], 0.12); // 手前の草の葉先
    if (G.dunes && veg >= gTh) { const dn = Math.sin(D * 7 + X * 1.4 + n2(X, D * 2) * 4); if (dn > 0.55) c = mix(c, [255, 240, 200], 0.18); else if (dn < -0.7) c = mix(c, [60, 40, 30], 0.16); } // 砂丘の筋
    if (G.pebbles && veg >= gTh && fleck > 0.62) c = mix(T.stone, [0, 0, 0], 0.15); // 荒れ地の小石
    if (veg > snowTh) { c = G.snow; g.cls[i] = 8; }
    else if (veg < gTh && z > 0.35 && hashF(x, y) < 0.04 + 0.12 * z) g.blades.push(x, y, 1 + Math.round(z * 3), Math.round(z * 100)); // 風でゆれる草の葉（x, y, 高さ, 奥行き）
    if (G.lava > 0 && Math.abs(n2(X * 2.5, D * 6) - 0.5) < 0.016 * G.lava) { c = [60, 40, 36]; g.emit.push([x, y]); g.cls[i] = 9; }
    put(i, c);
  } };
  for (let y = 0; y < H; y += 6) { yield; mainRows(y, Math.min(H, y + 6)); }
  // 岸：水のとなりの地面は浜（凍っていれば雪）
  yield;
  const shoreRows = (y0, y1) => { for (let y = y0; y < y1; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (g.mask[i] !== K.GROUND) continue;
    const nb = [i - 1, i + 1, i - W, i + W].some((j) => j >= 0 && j < n && (g.mask[j] === K.WATER || g.mask[j] === K.ICE));
    if (nb) { put(i, Wt.frozen > 0.45 ? G.snow : G.sand); if (g.cls[i] !== 8) g.cls[i] = 7; }
  } };
  for (let y = HZ + 2; y < H; y += 24) { yield; shoreRows(y, Math.min(H, y + 24)); }
  // 水の岸からの近さ（ドット・横1・たて2 の重さ）：冬に岸から凍る・暑さの危機で岸から干あがる（season.js）
  //   12/12：ななめも見る2回のなぞり（前は 横とたての近い方だけで、氷のふちが四角い階段になっていた）。地平より上・窓のはしは岸にしない
  if (g.water.length) {
    const D = new Float32Array(n).fill(1e4);
    for (let y = HZ + 1; y < H; y += 32) { yield; shorePass(D, g.mask, W, H, HZ, y, Math.min(H, y + 32), 1); }
    for (let y = H - 1; y > HZ; y -= 32) { yield; shorePass(D, g.mask, W, H, HZ, y, Math.max(HZ, y - 32), -1); }
    for (const i of g.water) g.rank[i] = Math.min(255, Math.round(D[i]));
  }
  return g;
}

// 光を当てた背景を out（RGBA）に描く
// y0〜y1 の行だけ（scene.js が数こまに分けて ぬる。3秒ごとの光の変わり目は小さいので、行ごとに1こまずれても見えない）
// 岸からの近さの1回のなぞり（dir 1＝上から・-1＝下から）：D は水の所だけ大きな数で始める。横1・たて2・ななめ √5
const DG = Math.sqrt(5);
export function shorePass(D, mask, W, H, HZ, y0, y1, dir) {
  for (let y = y0; dir > 0 ? y < y1 : y > y1; y += dir) for (let k = 0; k < W; k++) {
    const x = dir > 0 ? k : W - 1 - k, i = y * W + x;
    if (mask[i] !== K.WATER) { D[i] = 0; continue; }
    let d = D[i];
    const yy = y - dir;
    if (x - dir >= 0 && x - dir < W) d = Math.min(d, D[i - dir] + 1);
    if (yy > HZ && yy < H) { const r = yy * W + x; d = Math.min(d, D[r] + 2); if (x > 0) d = Math.min(d, D[r - 1] + DG); if (x < W - 1) d = Math.min(d, D[r + 1] + DG); }
    D[i] = d;
  }
}
export function lightLand(g, model, L, out, y0 = 0, y1 = g.H) {
  const { W, H, HZ, alb, face, far, edge } = g, mask = g.smask || g.mask, haze = model.sky.haze; // smask：冬に岸から凍った水（season.js）
  const up = Math.max(0, Math.min(1, L.key[1] * 1.2));
  // 山と丘の光の向き：太陽の左右（L.dir）。太陽が高い・見えない時も 少し左から（光は左上・12/13：昼に山の面が消えて 平たい壁に見えないよう）
  const dirF = L.dir - 0.35 * (1 - Math.abs(L.dir));
  for (let y = y0; y < Math.min(H, y1); y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, o = i * 4, k = mask[i];
    let c;
    if (k === K.SKY) c = skyColor(L, y, HZ, x);
    else {
      let lam;
      if (k === K.FAR || k === K.MID) lam = 0.5 + 0.5 * face[i] * dirF + 0.2 * up;
      else lam = 0.78;
      lam = Math.round((lam + dither(x, y) * 0.16) * 4) / 4;
      // 配列を作らずに計算（3秒ごとに全部のドットをぬるので）
      const a = i * 3, rim = edge[i] && (L.twi > 0.1 || Math.abs(L.dir) > 0.5) ? 36 * (0.4 + L.twi) : 0, ice = k === K.ICE ? 14 : 0;
      const hz = Math.min(0.95, haze * far[i] * (0.55 + 0.45 * L.day)), H0 = L.hazeC;
      for (let j = 0; j < 3; j++) { const v = alb[a + j] * (L.amb[j] + L.key[j] * lam) + L.key[j] * (rim + ice); out[o + j] = v + (H0[j] - v) * hz; }
      out[o + 3] = 255;
      continue;
    }
    out[o] = c[0]; out[o + 1] = c[1]; out[o + 2] = c[2]; out[o + 3] = 255;
  }
}

// 画面へ重ねる（毎こま）：地形は横に広く作ってあり、遠い所ほど少し、近い所ほど大きくずらして写す（ゆっくりした奥行きのずれ）
// cam.M：横のゆとり・cam.shift(k)：k（0 空〜1 手前）の層のずれ。vm に画面の種類（空・地面・水など）を入れる
export function composeLand(g, lit, b, vm, cam, L) {
  const GW = g.W, W = b.W, H = g.H, HZ = g.HZ, d = b.d, mask = g.smask || g.mask, M = cam.M, sF = cam.shift(0.12), sM = cam.shift(0.3);
  for (let y = 0; y < H; y++) {
    if (y > HZ + 1) { // 地面：行ごとに、その奥行きの分だけずらす（地面は平らなので行ごとでよい）
      const z = (y - HZ) / (H - HZ), off = M - cam.shift(0.35 + 0.65 * z), src = y * GW + off;
      d.set(lit.subarray(src * 4, (src + W) * 4), y * W * 4);
      vm.set(mask.subarray(src, src + W), y * W);
      continue;
    }
    if (sM === 0 && sF === 0) { // 層がずれない時（いまのカメラ）：行ごと写して、遠い山・中の山でない所だけ空に（12/9：1ドットずつ写すのが重かった。絵は同じ）
      const src = y * GW + M, row = y * W;
      d.set(lit.subarray(src * 4, (src + W) * 4), row * 4);
      for (let x = 0; x < W; x++) {
        const k = mask[src + x];
        if (k === K.MID || k === K.FAR) { vm[row + x] = k; continue; }
        vm[row + x] = K.SKY;
        if (k !== K.SKY) { const c = skyColor(L, y, HZ, x), o = (row + x) * 4; d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255; }
      }
      continue;
    }
    for (let x = 0; x < W; x++) {
      let gi = y * GW + x + M - sM, k = mask[gi];
      if (k !== K.MID) { gi = y * GW + x + M - sF; k = mask[gi]; if (k !== K.FAR) { gi = y * GW + x + M; k = K.SKY; } }
      const o = (y * W + x) * 4;
      vm[y * W + x] = k;
      if (k === K.SKY && mask[gi] !== K.SKY) { const c = skyColor(L, y, HZ, x); d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255; continue; } // 層がずれてできた空のすき間
      const s4 = gi * 4; d[o] = lit[s4]; d[o + 1] = lit[s4 + 1]; d[o + 2] = lit[s4 + 2]; d[o + 3] = 255;
    }
  }
}
