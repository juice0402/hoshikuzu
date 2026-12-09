// 時間帯と光（見た目だけ。しくみの時間とは別）：5分で1日（12/9 しょーくん「5分くらいで何か進んでほしい」・季節は season.js）。昼が約2/3、夜が約1/3
// 太陽の高さで 空の色・日ざし（暖色）・まわりの光（寒色の影）を決める。空の天体（太陽・月・輪）と雲もここ
import { makeRng } from '../../core/rng.js';
import { mix } from '../pixels.js';
import { dither, drawBall } from '../planet.js';

export const DAY_SEC = 300;
export const DAYLEN = 0.66;
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function dayPhase(nowMs, model) { const p = (nowMs / 1000) / DAY_SEC + model.fixed.dayOffset; return p - Math.floor(p); }
// 何日め（季節の時計 season.js が使う）
export function dayCount(nowMs, model) { return Math.floor((nowMs / 1000) / DAY_SEC + model.fixed.dayOffset); }
// 太陽：elev −1〜1（0 が地平）。x は窓の左（0）から右（1）。夜は月の道すじ mx
// day（季節の昼の長さ・season.js → sim/nature.js の seasonCurve）：0 極夜・0.5 ふつう（昼が DAYLEN）・1 白夜
// 昼の長さ f＝day の0.5 で DAYLEN。白夜に近いほど太陽は沈まずに地平の上を低く回り、極夜に近いほど昇らずに昼だけ地平の下が明るい
export const dayFrac = (day = 0.5) => (day <= 0.5 ? (DAYLEN * Math.max(0, day)) / 0.5 : DAYLEN + ((1 - DAYLEN) * (Math.min(1, day) - 0.5)) / 0.5);
export function sunAt(phase, day = 0.5) {
  const f = Math.min(0.995, Math.max(0.005, dayFrac(day)));
  const up = phase < f, a = up ? (Math.PI * phase) / f : Math.PI + (Math.PI * (phase - f)) / (1 - f);
  let elev = Math.sin(a) * (up ? 0.35 + 0.65 * ss(0.1, 0.45, f) : 1); // 短い昼は太陽が低い
  const d = ((phase - f / 2 + 1.5) % 1) - 0.5; // 南中からのずれ（-0.5〜0.5）
  const white = ss(0.85, 1, dayFrac(day)), polar = ss(0.15, 0, dayFrac(day)); // 白夜・極夜へ近づく強さ
  if (white > 0) elev += (0.08 + 0.3 * (1 + Math.cos(2 * Math.PI * d)) / 2 - elev) * white; // 沈まずに低く回る
  if (polar > 0) elev += (-0.06 - 0.34 * (1 - Math.cos(2 * Math.PI * d)) / 2 - elev) * polar; // 昇らない（昼は地平の下が明るいだけ）
  const k0 = f <= DAYLEN ? 1 / f : 1 / DAYLEN + (2.2 - 1 / DAYLEN) * ss(DAYLEN, 1, f), k = k0 + (2.2 - k0) * polar; // 左右の動き（白夜と極夜は窓の外を回ってくる）
  const vis = (up && polar < 0.5) || (white + polar > 0 && elev > -0.12); // ふつうの日は前と同じ（昼だけ）
  return { phase, elev, x: vis ? 0.5 + d * k : null, mx: vis || up ? null : (phase - f) / (1 - f) };
}

// 光：key（日ざし）と amb（まわりの光）は色ごとのかけ算（1 で そのまま）。zen・hor は空の色
// wx（天気）：over くもり具合 → 日ざしが弱まり、空が灰色に・heat 温めた → 日ざしが強く暖かく
export function lightAt(model, sun, wx = { over: 0, heat: 0 }) {
  const S = model.sky, e = sun.elev, over = wx.over || 0, heat = wx.heat || 0;
  const day = ss(-0.1, 0.28, e), twi = Math.max(0, 1 - Math.abs(e - 0.02) / 0.24), night = 1 - ss(-0.22, 0.02, e);
  let zen = mix([12, 16, 40], S.zen, day), hor = mix([32, 38, 74], S.hor, day); // 夜も物の形がわかる明るさ（12/8：夜が暗くて見えにくい）
  hor = mix(hor, S.dusk, twi * 0.8 * (1 - S.starsDay * 0.6));
  zen = mix(zen, mix(S.zen, [62, 56, 116], 0.55), twi * 0.4);
  const warm = 1 - ss(0.06, 0.5, e), up = ss(-0.04, 0.16, e);
  const key = [1.0, 0.97, 0.88].map((c, i) => (c + ([1.12, 0.68, 0.42][i] - c) * warm) * up * (1 - over * 0.7) * (1 + heat * [0.3, 0.18, 0.02][i])); // かけ算の色（小数）なので mix（整数にまるめる）は使わない
  if (over > 0) { const gz = (zen[0] + zen[1] + zen[2]) / 3, gh = (hor[0] + hor[1] + hor[2]) / 3; zen = mix(zen, [gz * 0.85, gz * 0.88, gz * 0.95], over * 0.75); hor = mix(hor, [gh, gh, gh * 1.04], over * 0.7); }
  const sky = mix(zen, hor, 0.5).map((c) => c / 255);
  const amb = sky.map((c, i) => (0.22 + c * 0.3 * day + [0.18, 0.24, 0.38][i] * night + [0.06, 0.02, 0.06][i] * twi) * (1 + over * 0.25 * day));
  const hazeC = mix(hor, zen, 0.15);
  return { zen, hor, key, amb, day, twi, night, hazeC, over, stars: Math.max(S.starsDay, night) * (1 - S.haze * 0.45) * (1 - over * 0.9), dir: sun.x == null ? 0 : (sun.x - 0.5) * 2 };
}

// 空のグラデーション（段で塗り、段のさかいを網の目でまぜる）
export function skyColor(L, y, HZ, x) {
  const k = Math.min(1, Math.max(0, y / HZ)) ** 1.25, n = 9;
  const s = Math.max(0, Math.min(n, Math.floor(k * n + dither(x, y) * 0.9))) / n;
  return mix(L.zen, L.hor, s);
}

// 星（窓の大きさごとに1回）
const starCache = new Map();
export function starsFor(W, HZ, seed) {
  const k = `${W}x${HZ}:${seed}`;
  if (!starCache.has(k)) {
    const r = makeRng('land-stars', k);
    starCache.set(k, Array.from({ length: Math.round((W * HZ) / 70) }, () => [r.int(0, W - 1), r.int(0, HZ - 1), r.next() ** 2.4, r.range(0, 6.3)]));
  }
  return starCache.get(k);
}

// 太陽・月・輪（空の所だけに描く。mask[i] が 1 の所が空）
const STAR = [230, 236, 255];
export function drawSkyBodies(b, g, model, L, sun, bodies, t) {
  const { W, HZ, mask } = g, d = b.d, moons = [];
  const onSky = (x, y) => x >= 0 && y >= 0 && x < W && y < g.H && mask[y * W + x] === 1;
  const put = (x, y, c, a = 1) => { if (!onSky(x, y)) return; const o = (y * W + x) * 4; d[o] += (c[0] - d[o]) * a; d[o + 1] += (c[1] - d[o + 1]) * a; d[o + 2] += (c[2] - d[o + 2]) * a; };
  // 星（夜と、空気のうすい星の昼）
  if (L.stars > 0.05) for (const [x, y, br, ph] of starsFor(W, HZ, model.fixed.terrainSeed)) {
    const a = L.stars * (0.25 + 0.75 * br) * (0.75 + 0.25 * Math.sin(t * 1.5 + ph)) * (1 - (y / HZ) * 0.6);
    if (a > 0.06) put(x, y, STAR, Math.min(1, a));
  }
  // 惑星の輪：空をまたぐ大きな弧（昼は明るく、夜はうっすら）
  if (bodies?.ring) {
    const cx = W * 0.62, cy = HZ + g.H * 0.55, rx = W * 0.95, ry = g.H * 0.82, a0 = bodies.ring.bins;
    const rc = mix([214, 200, 176], L.hor, 0.35); // 輪の色はこまに1回（12/9：ドットごとに配列を作っていた）
    for (let x = 0; x < W; x++) {
      const u = (x - cx) / rx;
      if (Math.abs(u) >= 1) continue;
      const yy = cy - ry * Math.sqrt(1 - u * u);
      for (let j = 0; j < a0.length; j += 2) {
        const al = a0[j] * (0.25 + 0.55 * L.day + 0.15 * L.twi);
        if (!al) continue;
        put(x, Math.round(yy - j * 0.5), rc, al * 0.7);
      }
    }
  }
  // 月：満ち欠けは太陽の向きから
  for (const m of bodies?.moons ?? []) {
    const f = (m.ph / 6.283 + t * m.sp * 0.02) % 1, mx = Math.round(f * (W + 30) - 15), my = Math.round(HZ * (0.16 + 0.1 * Math.sin(f * Math.PI)) + m.rad);
    const sx = sun.x == null ? (m.ph > 3 ? -1 : 1) : sun.x * W - mx, sy = sun.x == null ? 0.7 : (HZ - sun.elev * HZ) - my;
    const l = Math.hypot(sx, sy * 0.4, 30) || 1, Lm = [sx / l, (sy * 0.4) / l, 30 / l];
    drawBallMasked(b, g, mx, my, m.rad * 2, Lm, m.col, L);
    moons.push([mx, my, m.rad * 2]);
  }
  // 太陽
  if (sun.x != null && sun.elev > -0.1) {
    const r = model.sky.sun, sx = Math.round(sun.x * W), sy = Math.round(HZ - sun.elev * HZ * 0.92);
    const low = 1 - ss(0.05, 0.4, sun.elev), core = mix([255, 252, 236], [255, 214, 150], low), edge = mix([255, 228, 170], [255, 150, 90], low);
    const a = 1 - L.over * 0.85; // くもりや雨の日は、雲の向こうにぼんやり
    for (let y = -r - 1; y <= r + 1; y++) for (let x = -r - 1; x <= r + 1; x++) { const q = Math.hypot(x, y); if (q <= r + 0.4) put(sx + x, sy + y, q < r - 1.2 ? core : edge, a); }
  }
  return moons;
}
// 太陽がどれだけ空に見えているか（0〜1・窓の外の左右と上は空とみなす）。山のうしろにかくれた時は、なめらかな光のにじみも弱める（12/8：山の手前に太陽が出て見えた）
export function sunVisible(g, model, sun) {
  if (sun.x == null || sun.elev <= -0.1) return 0;
  const r = model.sky.sun, sx = Math.round(sun.x * g.W), sy = Math.round(g.HZ - sun.elev * g.HZ * 0.92);
  let n = 0, on = 0;
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
    if (x * x + y * y > r * r + 0.5) continue;
    const X = sx + x, Y = sy + y; n++;
    if (X < 0 || X >= g.W || Y < 0 || (Y < g.H && g.mask[Y * g.W + X] === 1)) on++;
  }
  return n ? on / n : 0;
}
// 月を空にだけ描く（drawBall で一時的な画面に描いてから、空の所へ写す）
const moonBuf = { W: 0, H: 0, d: null };
function drawBallMasked(b, g, cx, cy, r, Lm, col, L) {
  const S = 2 * r + 3;
  if (moonBuf.W !== S) { moonBuf.W = S; moonBuf.H = S; moonBuf.d = new Uint8ClampedArray(S * S * 4); }
  moonBuf.d.fill(0);
  drawBall(moonBuf, r + 1, r + 1, r, Lm, col);
  const tint = mix([255, 255, 255], L.hor, 0.25 * L.day);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const o = (y * S + x) * 4;
    if (!moonBuf.d[o + 3]) continue;
    const X = cx - r - 1 + x, Y = cy - r - 1 + y;
    if (X < 0 || Y < 0 || X >= g.W || Y >= g.H || g.mask[Y * g.W + X] !== 1) continue;
    // 昼は暗い面がすけて空になじむ（明るい所だけ見える）。夜は暗い面もうっすら
    const lum = (moonBuf.d[o] + moonBuf.d[o + 1] + moonBuf.d[o + 2]) / 3, i = (Y * g.W + X) * 4;
    const a = Math.min(1, (lum / 150) ** 1.3) * (0.62 + 0.38 * (1 - L.day)) + 0.15 * L.night;
    for (let c = 0; c < 3; c++) b.d[i + c] += ((moonBuf.d[o + c] * tint[c]) / 255 - b.d[i + c]) * Math.min(1, a);
  }
}

// 雲：重ねた円のかたまり（形は惑星ごとに1回）。上は日ざしで明るく、下は影。夕方は下がオレンジ
export function makeClouds(model, W, HZ, over = 0) {
  const r = makeRng('land-clouds', model.fixed.terrainSeed), cov = Math.max(model.sky.clouds, over), n = Math.round(2 + cov * 9 + over * 8);
  return Array.from({ length: n }, (_, i) => {
    const w = r.int(16, 40 + Math.round(over * 24)), h = r.int(5, 11 + Math.round(over * 5)), blobs = Array.from({ length: r.int(3, 6) }, () => [r.range(0.15, 0.85) * w, r.range(0.35, 0.8) * h, r.range(0.3, 0.55) * h]);
    return { x0: r.range(0, W + 60), y: Math.round(HZ * r.range(0.08, 0.62)), w, h, blobs, sp: r.range(0.6, 1.6) * (i % 3 === 0 ? 1.4 : 1), far: r.next() };
  });
}
export function drawClouds(b, g, clouds, L, model, t) {
  const { W, mask } = g, d = b.d, wind = model.fixed.wind;
  // 雲も地面と同じ光：白 ×（まわりの光＋日ざし×向き）。上は日ざしを受け、下はまわりの光だけ
  const albedo = mix([246, 246, 252], L.hor, 0.15), tone = (lam) => albedo.map((c, i) => Math.min(255, c * (L.amb[i] * 1.15 + L.key[i] * lam)));
  const lit = tone(0.95), shade = tone(0.25), mid = mix(lit, shade, 0.5); // まん中の色もこまに1回（12/9：ドットごとに配列を作っていた）
  for (const c of clouds) {
    const span = W + c.w + 40, x0 = Math.round((((c.x0 + t * c.sp * wind * 0.8) % span) + span) % span) - c.w - 20;
    if (!c.shape) { // 形（中か・ふちか）は雲ごとに1回だけ計算してとっておく
      // 円のかたまりが w×h の箱からはみ出す分も入れる（はみ出しを切ると、上や横がまっすぐの四角い雲になる）。底だけは平らなまま
      let ox = 0, x1 = c.w, oy = 0;
      for (const [bx, by, br] of c.blobs) { ox = Math.min(ox, Math.floor(bx - br * 1.6)); x1 = Math.max(x1, Math.ceil(bx + br * 1.6) + 1); oy = Math.min(oy, Math.floor(by - br)); }
      c.ox = ox; c.oy = oy; c.sw = x1 - ox; c.sh = c.h - oy;
      c.shape = new Uint8Array(c.sw * c.sh);
      for (let y = 0; y < c.sh; y++) for (let x = 0; x < c.sw; x++) {
        const px = x + ox, py = y + oy;
        let inside = false, edge = 1;
        for (const [bx, by, br] of c.blobs) { const q = Math.hypot((px - bx) / 1.6, py - by) / br; if (q < 1) { inside = true; edge = Math.min(edge, q); } }
        if (inside && !(py > c.h - 2 && (x + y) & 1)) c.shape[y * c.sw + x] = edge > 0.82 ? 2 : 1;
      }
    }
    for (let y = 0; y < c.sh; y++) for (let x = 0; x < c.sw; x++) {
      const sv = c.shape[y * c.sw + x];
      if (!sv) continue;
      const edge = sv === 2 ? 1 : 0, X = x0 + x + c.ox, Y = c.y + y + c.oy;
      if (X < 0 || X >= W || Y < 0 || mask[Y * W + X] !== 1) continue;
      const kk = y / c.sh + dither(X, Y) * 0.25, col = kk < 0.45 ? lit : kk < 0.72 ? mid : shade;
      const o = (Y * W + X) * 4, a = (edge ? 0.55 : 0.92) * (0.6 + 0.4 * (1 - c.far * 0.5));
      d[o] += (col[0] - d[o]) * a; d[o + 1] += (col[1] - d[o + 1]) * a; d[o + 2] += (col[2] - d[o + 2]) * a;
    }
  }
}
