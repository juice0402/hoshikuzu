// 窓の外の宇宙：星雲と星（とっておく）・太陽・星屑の円盤・惑星・月・輪・引き寄せの光・さわった所からの光
// ドット絵の層は drawSpaceScene、なめらかな光（にじみ・光の筋・空気の輪）は drawSpaceGlow（'lighter' で足す）
// 月と輪は見た目だけ（惑星の seed と名前で決まる。しくみは変えない）
import { makeRng } from '../core/rng.js';
import { makeNoise, makePlanetArtSteps, warmPlanetSteps, drawPlanet, drawBall, dither } from './planet.js';
import { ENERGY_COL } from './land/things.js';
import { mix, hsl } from './pixels.js';
import { glowAt } from './room.js';
import { drawSpiceFx, drawSpiceGlow } from './forming.js';
import { wreckClock, wreckTint, shatterPlanet, drawWreck, wreckGlow, warmShatter } from './wreck.js';
import { shatterSmooth } from './land/crisis.js';

const canvasOf = (w, h) => { const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h }); return { c, ctx: c.getContext('2d'), w, h }; };
const STAR = [[255, 255, 255], [204, 222, 255], [255, 242, 214], [255, 206, 176], [186, 204, 255]];
const DUST_TILT = -0.28;

// 窓の大きさ（w×h）と宇宙の seed で、動かない背景を作る（makeSpaceSteps は8行ごとに一休み：くだける星の間に前もって作る＝main.js）
export function makeSpace(w, h, seed) { const it = makeSpaceSteps(w, h, seed); let r; do r = it.next(); while (!r.done); return r.value; }
export function* makeSpaceSteps(w, h, seed) {
  const r = makeRng('space', seed);
  const sp = { w, h, seed, center: [w >> 1, Math.round(h * 0.52)], R: Math.round(Math.min(w, h * 0.8) * 0.27) };
  sp.sun = [Math.round(w * 0.12), Math.round(h * 0.085)];
  const dx = sp.sun[0] - sp.center[0], dy = sp.sun[1] - sp.center[1], dl = Math.hypot(dx, dy);
  const L = [(dx / dl) * 0.9, (dy / dl) * 0.9, 0.44], ll = Math.hypot(...L); // 光は左上の少しうしろから（夜がわが右下に見える）
  sp.L = L.map((v) => v / ll);
  // 星雲：ゆがめた乱数を4段にして網の目でまぜる（ドット）。同じ形を小さくなめらかに（光の層でにじませる）
  const hueA = r.range(195, 295), hueB = hueA + r.range(50, 110) * (r.next() < 0.5 ? -1 : 1);
  const cA = hsl(hueA, 62, 48), cB = hsl(hueB, 66, 52);
  const n1 = makeNoise(`${seed}:neb1`, 5), n2 = makeNoise(`${seed}:neb2`, 3);
  const band = (x, y) => { const p = (x / w + y / h - 1.02) / 0.34; return Math.exp(-p * p); }; // 右上から左下へ流れる星の川
  const bg = new Uint8ClampedArray(w * h * 4), soft = canvasOf(Math.ceil(w / 4), Math.ceil(h / 4)), simg = soft.ctx.createImageData(soft.w, soft.h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (x === 0 && (y & 7) === 7) yield;
    const u = (x / w) * 0.9, v = y / h, wq = n2(u * 0.8, v * 0.8);
    const q = Math.max(0, (n1((u + wq * 0.35) % 1, Math.min(1, v * 0.85 + wq * 0.15)) - 0.42) * 2.4) * (0.3 + 0.7 * band(x, y));
    const col = mix(cA, cB, Math.min(1, Math.max(0, (n2((u * 1.7) % 1, v) - 0.38) * 2.6)));
    const lvl = Math.max(0, Math.min(4, Math.floor(q * 4.2 + dither(x, y) * 0.9)));
    const sd = Math.min(1, (Math.hypot(x - sp.sun[0], y - sp.sun[1]) / Math.hypot(w, h)) * 1.7);
    const c = mix(mix([16, 12, 30], [5, 6, 15], sd), col, [0, 0.07, 0.13, 0.2, 0.28][lvl]), o = (y * w + x) * 4;
    bg[o] = c[0]; bg[o + 1] = c[1]; bg[o + 2] = c[2]; bg[o + 3] = 255;
    if (!(x & 3) && !(y & 3)) { const so = ((y >> 2) * soft.w + (x >> 2)) * 4; simg.data[so] = col[0]; simg.data[so + 1] = col[1]; simg.data[so + 2] = col[2]; simg.data[so + 3] = Math.min(255, q * 230); }
  }
  soft.ctx.putImageData(simg, 0, 0);
  sp.soft = soft;
  // 星：暗い星がたくさん、明るい星は少し（明るい星は十字に光る）。星の川に多い
  const put = (x, y, c, a) => { if (x < 0 || y < 0 || x >= w || y >= h) return; const o = (y * w + x) * 4; bg[o] += (c[0] - bg[o]) * a; bg[o + 1] += (c[1] - bg[o + 1]) * a; bg[o + 2] += (c[2] - bg[o + 2]) * a; };
  sp.twinkle = [];
  const N = Math.round((w * h) / 50);
  for (let i = 0; i < N; i++) {
    const x = r.int(0, w - 1), y = r.int(0, h - 1);
    if (r.next() > 0.22 + 0.78 * band(x, y)) continue;
    const b = r.next() ** 3.2, c = STAR[r.int(0, STAR.length - 1)];
    put(x, y, c, 0.18 + 0.8 * b);
    if (b > 0.5) for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) put(x + ox, y + oy, c, 0.3 * b);
    if (b > 0.85) for (const [ox, oy] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) put(x + ox, y + oy, c, 0.14);
    if (b > 0.22 && b < 0.7 && sp.twinkle.length < 30) sp.twinkle.push([x, y, c, r.range(0, 6.3), b]);
  }
  // 太陽（左上。窓のふちに少しかかる）
  const [sx, sy] = sp.sun;
  for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) {
    const d = Math.hypot(x, y);
    if (d <= 6.3) put(sx + x, sy + y, d < 3.5 ? [255, 252, 242] : d < 5 ? [255, 238, 196] : [255, 204, 140], 1);
  }
  sp.bg = bg;
  // 星屑のつぶ（はじめに1回だけ作る）
  sp.dust = Array.from({ length: 260 }, () => ({ u: r.next() ** 0.8, a: r.range(0, Math.PI * 2), b: r.range(0.35, 1), j: r.range(-1.2, 1.2) }));
  return sp;
}

// くだける星の間に、宇宙の背景と いまの星の絵の材料を少しずつ作っておく（宇宙へ移るこまを軽く・12/9 夜）
export function* prepSpaceSteps(w, h, seed, key, pv, st = {}) {
  const sp = yield* makeSpaceSteps(w, h, seed);
  if (key) {
    yield* extrasSteps(sp, key, pv?.choice, st.tilt ?? null, st.moons || []); // 星の絵の材料・輪と月（drawSpaceScene と同じ引数）
    const R = sp.R, o = { civLights: st.civLights, heat: st.heat, cityRGB: ENERGY_COL[st.cityEnergy] };
    if (pv) {
      yield* warmPlanetSteps(sp.ex.art, pv, R, o); // 表面の地図と球の形（くだける間は この時の姿のまま＝地図をぬりなおさない）
      // 描く道具を温める（はじめて描くこまが 10〜20ms 重かった）：惑星は横の帯4つずつ2回・輪のドットは1500ずつ
      const S = R * 2 + 1, bh = Math.ceil(S / 4), band = bufLike(S + 2, bh), scr = bufLike(sp.w, sp.h);
      for (let k = 0; k < 8; k++) { yield; drawPlanet(band, pv, sp.ex.art, R + 1, R - (k & 3) * bh, R, 0, sp.L, o); }
      const rp = sp.ex.ringPix; if (rp) for (let k = 0; k < 3; k++) { yield; blendPix(scr, rp.back); blendPix(scr, rp.front); }
      sp.frozen = { name: pv.name, pv, o }; yield; warmShatter(sp);
      for (let k = 0; k < 4; k++) { yield; shatterPlanet(scr, sp.center[0], sp.center[1], R, k & 1 ? 0.95 : 0.6, 0, sp.bg); } // くだける絵も（ずれる時・われめ）
    }
  }
  return sp;
}
// 画面の buffer（pixels.js の makeBuffer）と同じ形の入れ物：温める時に形がちがうと、本番のこまで作りなおしになって重い
const bufLike = (W, H) => ({ c: null, ctx: null, img: null, W, H, d: new Uint8ClampedArray(W * H * 4) });
export const spaceReady = (sp, w, h, seed, key) => !!sp && sp.w === w && sp.h === h && sp.seed === seed && (!key || sp.exKey === key);

// 輪と月の決め方（宇宙と地上の空で同じ。惑星の seed と名前で決まる・見た目だけ）
// extra：生まれかけの「衝突」でふえた月（'rock' か 'ice'・ルール版3）。seed の月のうしろに足す
const bodyMemo = new Map();
export function skyBodies(key, extra = []) {
  const mk = extra.length ? `${key}|${extra.join(',')}` : key;
  if (bodyMemo.has(mk)) return bodyMemo.get(mk);
  const r = makeRng('space-extras', key);
  const ring = r.next() < 0.4 ? { inn: 1.3 + r.range(0, 0.1), out: 1.8 + r.range(0, 0.35), k: r.range(0.17, 0.27), bins: Array.from({ length: 18 }, () => (r.next() < 0.2 ? 0 : r.range(0.35, 0.85))) } : null;
  const nm = r.next() < 0.3 ? 0 : r.next() < 0.7 ? 1 : 2;
  const moons = Array.from({ length: nm }, (_, j) => {
    const n = makeNoise(`${key}:moon${j}`, 3), hue = r.range(15, 250), sat = r.range(4, 20);
    return { rad: Math.round(r.range(3, 6.4)), aR: r.range(1.7, 2.15), k: r.range(0.22, 0.34), ph: r.range(0, 6.3), sp: r.range(0.05, 0.1), col: (x, y) => { const v = n(x * 0.25 + 0.5, y * 0.5 + 0.5); return hsl(hue, sat, v < 0.42 ? 34 : 46 + (v - 0.5) * 30); } };
  });
  const more = extra.map((kind, j) => {
    const q = makeRng('impact-moon', key, j), n = makeNoise(`${key}:imoon${j}`, 3), ice = kind === 'ice';
    const hue = ice ? q.range(195, 215) : q.range(15, 40), sat = ice ? q.range(10, 24) : q.range(6, 16), lit = ice ? 58 : 40;
    return { impact: true, rad: Math.round(q.range(2.5, 5)), aR: q.range(1.5, 2.45), k: q.range(0.2, 0.36), ph: q.range(0, 6.3), sp: q.range(0.06, 0.12), col: (x, y) => { const v = n(x * 0.25 + 0.5, y * 0.5 + 0.5); return hsl(hue, sat, v < 0.42 ? lit - 12 : lit + (v - 0.5) * 30); } };
  });
  const b = { ring, moons: [...moons, ...more] };
  bodyMemo.set(mk, b);
  return b;
}
// 惑星ごとの絵の材料・輪・月（惑星・月の数・軸の傾きが変わった時だけ）
// tiltDeg：しくみの軸の傾き（度・ルール版3）。向きは seed の傾きと同じがわ。null なら seed の傾きのまま（前の星）
function extras(sp, key, choice, tiltDeg = null, extra = []) { const it = extrasSteps(sp, key, choice, tiltDeg, extra); let r; do r = it.next(); while (!r.done); return r.value; }
function* extrasSteps(sp, key, choice, tiltDeg = null, extra = []) {
  if (sp.exKey !== key) { sp.exArt = yield* makePlanetArtSteps(key); sp.exArt.base = sp.exArt.tilt; sp.exKey = key; sp.exM = null; sp.exT = null; }
  const art = sp.exArt, mk = extra.join(',');
  const want = tiltDeg == null ? art.base : (art.base < 0 ? -1 : 1) * tiltDeg * (Math.PI / 180);
  if (sp.exM === mk && sp.exT === want) return sp.ex;
  if (art.tilt !== want) { art.tilt = want; art.geoR = -1; } // 球の読み方を作りなおす
  const R = sp.R, b = skyBodies(key, extra);
  const moons = b.moons.map((m, j) => ({ ...m, a: R * m.aR + j * (m.impact ? 6 : 12) }));
  sp.ex = { art, ring: b.ring, moons, base: b.moons.length - extra.length, ringPix: b.ring ? yield* ringPixels(sp, art, b.ring, choice) : null };
  sp.exM = mk; sp.exT = want;
  return sp.ex;
}
// 輪のドット（動かないので1回だけ）。奥の半分は惑星のうしろ、手前の半分は前。太陽と反対がわは惑星の影
function* ringPixels(sp, art, ring, choice) { // 8行ごとに一休み
  const [cx, cy] = sp.center, R = sp.R, ca = Math.cos(art.tilt), sa = Math.sin(art.tilt), L = sp.L, l2 = Math.hypot(L[0], L[1]);
  const base = choice === 'ice' ? [206, 222, 242] : choice === 'mystic' ? [214, 176, 242] : [222, 196, 160];
  const ext = Math.ceil(R * ring.out) + 1, back = [], front = [];
  for (let y = -ext; y <= ext; y++) for (let x = -ext; x <= ext; x++) {
    if (x === -ext && (y & 7) === 7) yield;
    const u = x * ca + y * sa, w = (-x * sa + y * ca) / ring.k, rr = Math.hypot(u, w) / R;
    if (rr < ring.inn || rr > ring.out) continue;
    const bin = ring.bins[Math.min(ring.bins.length - 1, Math.floor(((rr - ring.inn) / (ring.out - ring.inn)) * ring.bins.length))];
    if (!bin) continue;
    const X = cx + x, Y = cy + y, a = bin * (0.75 + dither(X, Y) * 0.3);
    const along = (x * L[0] + y * L[1]) / l2, perp = Math.abs((x * L[1] - y * L[0]) / l2);
    const shade = along < 0 && perp < R && w < 0 ? 0.3 : 0.95; // 惑星の影
    const c = base.map((v, i) => v * shade * (0.9 + 0.1 * Math.sin(rr * 40 + i)));
    (w > 0 ? front : back).push([X, Y, c, a]);
  }
  // 毎こま重ねるので、場所・色・濃さを型つき配列に（12/9 夜：配列の配列だと1こま 4〜6ms）
  const pack = (arr) => {
    const o = new Int32Array(arr.length), col = new Float32Array(arr.length * 3), al = new Float32Array(arr.length); let m = 0;
    for (const [X, Y, c, a] of arr) { if (X < 0 || Y < 0 || X >= sp.w || Y >= sp.h) continue; o[m] = (Y * sp.w + X) * 4; col[m * 3] = c[0]; col[m * 3 + 1] = c[1]; col[m * 3 + 2] = c[2]; al[m] = a; m++; }
    return { o, c: col, a: al, n: m };
  };
  return { back: pack(back), front: pack(front) };
}
function blendPix(b, P) { const d = b.d, { o, c, a, n } = P; for (let i = 0; i < n; i++) { const k = o[i], q = i * 3, f = a[i]; d[k] += (c[q] - d[k]) * f; d[k + 1] += (c[q + 1] - d[k + 1]) * f; d[k + 2] += (c[q + 2] - d[k + 2]) * f; } }

const add = (b, x, y, c, a) => {
  x = Math.round(x); y = Math.round(y);
  if (x < 0 || y < 0 || x >= b.W || y >= b.H) return;
  const o = (y * b.W + x) * 4, d = b.d;
  d[o] = Math.min(255, d[o] + c[0] * a); d[o + 1] = Math.min(255, d[o + 1] + c[1] * a); d[o + 2] = Math.min(255, d[o + 2] + c[2] * a);
};

// st：parts（さわった光）・grow（惑星ができていく 0..1）・key（惑星の seed と名前）・civLights・heat（生まれたての熱）・collectors
export function drawSpaceScene(b, sp, v, t, st) {
  b.d.set(sp.bg);
  for (const [x, y, c, ph, bb] of sp.twinkle) { const k = Math.sin(t * 1.7 + ph); if (k > 0.3) add(b, x, y, c, (k - 0.3) * bb * 0.9); }
  const [cx, cy] = sp.center, info = { sats: [], planet: null, core: null };
  const collapse = v.planet ? Math.min(1, st.grow * 1.6) : 0;
  wreckClock(v, t, st.calm); // くだけた星（wreck.js）：くだける途中を見ていた時だけ、とび散る
  if (collapse < 1) info.core = drawDust(b, sp, v.totalGathered * 150 / (v.formAt || 150), t, collapse, /* 12/14：集める回数を 60 にしても、えらべる時の雲の大きさは前と同じ */ TINT[v.firstPick] || (v.wreck ? wreckTint(v.wreck) : null), st.swell || 0);
  if (!v.planet && v.wreck) info.wreck = drawWreck(b, sp, v, t, add);
  if (v.planet) {
    const ex = extras(sp, st.key, v.planet.choice, st.tilt ?? null, st.moons || []), full = st.grow >= 1;
    const R = Math.max(1, Math.round(sp.R * (1 - (1 - st.grow) ** 3)));
    const ca = Math.cos(ex.art.tilt), sa = Math.sin(ex.art.tilt);
    const moonAt = (m) => { const th = m.ph + t * m.sp, x = Math.cos(th) * m.a, y = Math.sin(th) * m.a * m.k; return [cx + x * ca - y * sa, cy + x * sa + y * ca, Math.sin(th) > 0]; };
    // 衝突でできた月は、かけらが集まってから少しずつ大きくなる（押した時の月の数＝できる月の番号）
    const imp = st.spice?.impact || [], grow = (j) => { const h = imp.find((x) => x.moon === j - ex.base); return h && h.age < 2800 ? Math.max(0, Math.min(1, (h.age - 1000) / 1500)) : 1; };
    const ball = (m, j, x, y) => { const g = grow(j); if (g > 0) drawBall(b, x, y, Math.max(1, Math.round(m.rad * g)), sp.L, m.col); };
    if (full) ex.moons.forEach((m, j) => { const [x, y, fr] = moonAt(m); if (!fr) ball(m, j, x, y); });
    if (full && ex.ringPix) blendPix(b, ex.ringPix.back);
    const fz = v.planet.shatter && sp.frozen?.name === v.planet.name ? sp.frozen : null; // くだける間は前もって作った姿のまま（地図のぬりなおし 30ms をさける）
    const pl = drawPlanet(b, fz ? fz.pv : v.planet, ex.art, cx, cy, R, t, sp.L, fz ? fz.o : { civLights: st.civLights, heat: st.heat, cityRGB: ENERGY_COL[st.cityEnergy] });
    info.shatter = v.planet.shatter ? shatterSmooth(v.planet.shatter.progress, t) : 0;
    if (info.shatter) shatterPlanet(b, cx, cy, R, info.shatter, t, sp.bg); // くだける：光るわれめ・かけらが はなれる
    if (full && ex.ringPix) blendPix(b, ex.ringPix.front);
    if (full) ex.moons.forEach((m, j) => { const [x, y, fr] = moonAt(m); if (fr) ball(m, j, x, y); });
    if (full && st.spice) drawSpiceFx(b, cx, cy, R, st.spice, sp.L);
    info.planet = { R, ...pl };
    sats(b, info, st.collectors, t, cx, cy, R * 1.3, ex.art.tilt, R);
  } else sats(b, info, st.collectors, t, cx, cy, (info.core?.outer ?? 20) * 0.9, DUST_TILT, 0);
  // さわった所から窓の中へ集まる光（尾を引く）
  for (const p of st.parts) {
    const d = p.d * (1 - p.t), a = 1 - p.t;
    add(b, cx + Math.cos(p.a) * d, cy + Math.sin(p.a) * d, [220, 232, 255], a);
    add(b, cx + Math.cos(p.a) * (d + 3), cy + Math.sin(p.a) * (d + 3), [150, 170, 255], a * 0.45);
  }
  return info;
}

// 1つめの材料をえらんだあと、円盤がその色にそまる（2つめをえらぶまで）
const TINT = { rock: [236, 168, 104], ice: [150, 212, 255], mystic: [204, 140, 255] };
// 星屑の円盤：まんなかのかたまり（集めるほど大きい）と、まわりをまわるつぶ（内がわほど速い）
function drawDust(b, sp, g, t, collapse, tint, swell = 0) { // swell：12/15 U2 はじめの集めるの段が上がった時の ふくらみ（0〜1・すぐ消える）
  const [cx, cy] = sp.center, rc = Math.min(9, 1.4 + Math.sqrt(g) * 0.5) * (1 - collapse) * (1 + 0.35 * swell);
  const n = Math.min(sp.dust.length, 70 + Math.floor(g * 1.3)), outer = (rc * 3.4 + 16) * (1 - collapse * 0.85) * (1 + 0.12 * swell);
  const ca = Math.cos(DUST_TILT), sa = Math.sin(DUST_TILT), back = [], front = [];
  for (let i = 0; i < n; i++) {
    const p = sp.dust[i], r = rc * 1.5 + p.u * outer, w = 0.7 * (12 / Math.max(4, r)) ** 1.5, a = p.a + t * w;
    const x = Math.cos(a) * r, y = Math.sin(a) * r * 0.32 + p.j;
    const k = p.u, c0 = k < 0.35 ? mix([255, 230, 176], [246, 156, 128], k / 0.35) : mix([246, 156, 128], [140, 136, 236], Math.min(1, (k - 0.35) / 0.5));
    const col = tint ? mix(c0, tint, 0.8) : c0;
    (Math.sin(a) < 0 ? back : front).push([cx + x * ca - y * sa, cy + x * sa + y * ca, col, p.b * (0.7 + 0.5 * (1 - k)) * (1 + 0.7 * swell)]);
  }
  for (const [x, y, c, a] of back) add(b, x, y, c, a);
  if (rc >= 1.5) drawBall(b, cx, cy, Math.round(rc), sp.L, tint ? mix([255, 206, 150], tint, 0.6) : [255, 206, 150], 0.25);
  else add(b, cx, cy, [255, 240, 210], 1);
  for (const [x, y, c, a] of front) add(b, x, y, c, a);
  return { rc, outer };
}

// 引き寄せの光（集める係）。惑星のうしろにいる間は見えない
function sats(b, info, n, t, cx, cy, base, tilt, hideR) {
  const ca = Math.cos(tilt), sa = Math.sin(tilt);
  for (let i = 0; i < Math.min(n, 12); i++) {
    const rr = base + i * 2.6;
    for (let k = 0; k < 3; k++) {
      const a = t * (0.5 + i * 0.06) + i * 2.1 - k * 0.06, x = Math.cos(a) * rr, y = Math.sin(a) * rr * 0.36;
      if (hideR && Math.sin(a) < 0 && Math.hypot(x, y) < hideR + 1) continue;
      const X = cx + x * ca - y * sa, Y = cy + x * sa + y * ca;
      add(b, X, Y, [200, 226, 255], k ? 0.4 / k : 1);
      if (!k) info.sats.push([X, Y]);
    }
  }
}

// なめらかな光（ctx はゲームの1ピクセル＝窓の中の座標に合わせてある）
export function drawSpaceGlow(ctx, sp, info, t, st) {
  const { w, h } = sp, [sx, sy] = sp.sun, [cx, cy] = sp.center;
  const P = info.planet;
  ctx.save();
  // 星雲のにじみと光の筋は、惑星のうしろ（惑星の面にはかけない）
  ctx.beginPath(); ctx.rect(0, 0, w, h);
  if (P) ctx.arc(cx, cy, P.R + 0.5, 0, Math.PI * 2, true);
  ctx.clip('evenodd');
  ctx.imageSmoothingEnabled = true;
  ctx.globalAlpha = 0.55; ctx.drawImage(sp.soft.c, 0, 0, sp.soft.w * 4, sp.soft.h * 4); ctx.globalAlpha = 1;
  // 太陽：まぶしい芯・大きなにじみ・ゆっくりゆらぐ光の筋・レンズの光のつぶ
  const k = st.sunK;
  glowAt(ctx, sx, sy, 8, 8, '255,250,236', 0.95 * k);
  glowAt(ctx, sx, sy, 36, 36, '255,214,160', 0.42 * k);
  glowAt(ctx, sx, sy, 120, 120, '255,176,118', 0.14 * k);
  const base = Math.atan2(cy - sy, cx - sx), len = Math.hypot(w, h) * 1.1;
  for (let j = 0; j < (st.lite ? 0 : 5); j++) {
    const ang = base + (j - 2) * 0.17 + Math.sin(t * 0.25 + j * 1.7) * 0.03, wid = 7 + j * 3 + Math.sin(t * 0.4 + j) * 2;
    ctx.save(); ctx.translate(sx, sy); ctx.rotate(ang);
    const g = ctx.createLinearGradient(0, 0, len, 0);
    g.addColorStop(0, `rgba(255,226,180,${0.09 * k})`); g.addColorStop(0.6, `rgba(255,214,170,${0.03 * k})`); g.addColorStop(1, 'rgba(255,214,170,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, -1.5); ctx.lineTo(len, -wid); ctx.lineTo(len, wid); ctx.lineTo(0, 1.5); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
  for (const [f, r, a, c] of [[0.55, 5, 0.06, '255,200,150'], [1.25, 9, 0.05, '170,190,255'], [1.6, 4, 0.08, '200,255,220']]) glowAt(ctx, sx + (cx - sx) * f, sy + (cy - sy) * f, r, r, c, a * k);
  // 惑星：空気の輪（ひなたがわが強い）・町あかりと溶岩のにじみ・生まれる時の光
  if (P) {
    const R = P.R, rgb = P.rim.join(',');
    if (P.air) {
      for (const [ox, oy, a] of [[0, 0, 0.32], [sp.L[0] * R * 0.22, sp.L[1] * R * 0.22, 0.34]]) {
        const g = ctx.createRadialGradient(cx + ox, cy + oy, R * 0.88, cx + ox, cy + oy, R * 1.32);
        g.addColorStop(0, `rgba(${rgb},0)`); g.addColorStop(0.22, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`);
        ctx.fillStyle = g; ctx.fillRect(cx - R * 1.6, cy - R * 1.6, R * 3.2, R * 3.2);
      }
    }
    glowAt(ctx, cx + sp.L[0] * R * 0.5, cy + sp.L[1] * R * 0.5, R * 0.7, R * 0.7, '255,236,210', 0.1);
    for (const [x, y, lava] of P.lights) { // lava：1 溶岩・文字なら、めったに出ない地形の光の色
      if (typeof lava === 'string') glowAt(ctx, x + 0.5, y + 0.5, 4, 4, lava, 0.35);
      else glowAt(ctx, x + 0.5, y + 0.5, lava ? 5 : 3, lava ? 5 : 3, lava ? '255,120,50' : '255,200,120', lava ? 0.45 : 0.3);
    }
    if (st.grow < 1) glowAt(ctx, cx, cy, R * 2.4 + 6, R * 2.4 + 6, '255,240,222', (1 - st.grow) * 0.85);
    if (st.spice) drawSpiceGlow(ctx, cx, cy, R, st.spice);
  }
  // 星屑のかたまり：まんなかのにじみと円盤のかすみ
  if (info.core) {
    const { rc, outer } = info.core;
    glowAt(ctx, cx, cy, rc * 3 + 6, rc * 3 + 6, '255,206,150', 0.55);
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(DUST_TILT); ctx.scale(1, 0.34);
    glowAt(ctx, 0, 0, outer * 1.5 + rc, outer * 1.5 + rc, '190,150,255', 0.28);
    ctx.restore();
  }
  for (const [x, y] of info.sats) glowAt(ctx, x + 0.5, y + 0.5, 3, 3, '190,215,255', 0.5);
  if (info.shatter || info.wreck) wreckGlow(ctx, info, cx, cy, glowAt);
  ctx.restore();
}
