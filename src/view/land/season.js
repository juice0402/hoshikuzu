// 季節（見た目だけ・セーブしない）：1年＝YEAR_DAYS 日（1日＝5分）の中の位置 y から、星と窓の地域の季節の形（src/sim/nature.js の seasonCurve）を見る
//   12/9 しょーくん「自転軸や環境によっては四季がないこともある」「その星どうやって作ったの？→自分でもわからない、が理想」
//   → 決まった日の切りかえはなし。気温の動き t が上がる時は春・高い時は夏・下がる時は秋・低い時は冬（雪の量は t の深さ）
//     雨の動き wet が高い時は雨季（雨が多い・緑がこい）・低い時は乾季（草が黄色く・雨が少ない）。t も wet もほぼ0の星は一年中同じ景色
//     昼の長さ day（0 極夜〜0.5〜1 白夜）は sky.js の sunAt へ
// 重さ：地形の色は「季節の見た目の段が変わった時だけ」ぬりなおす（seasonLand）。絵の季節の形も段が変わった時だけ作る（seasonSprite・呼ぶ側でとっておく）
import { dayPhase, dayCount } from './sky.js';
import { hsl } from '../pixels.js';
import { K } from './terrain.js';
import { seasonCurve } from '../../sim/nature.js';

export const SEASON_DAYS = 1; // 季節1つぶんの日数（1年＝4つぶん）。12/9 しょーくん「早すぎたらちょっと戻すかも」→ ここを 2 などに
export const YEAR_DAYS = 4 * SEASON_DAYS;
const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const hash = (x, y) => { const h = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return h - Math.floor(h); };
const frac = (x) => ((x % 1) + 1) % 1, TAU = Math.PI * 2;

// 1年の中の位置 y（0 春のはじめ・0.25 夏至・0.5 秋のはじめ・0.75 冬至）。fix：{ year 0〜1 } か { season 0〜3 → y＝0・0.25・0.5・0.75 }（確かめ用）
export function yearAt(nowMs, model, fix = {}) {
  if (fix.year != null && Number.isFinite(fix.year)) return frac(fix.year);
  if (fix.season != null && Number.isFinite(fix.season)) return frac(fix.season / 4);
  return frac((dayCount(nowMs, model) + dayPhase(nowMs, model)) / YEAR_DAYS);
}

// 季節のきびしい時期（冬ごもりと渡りの暦）：寒い時期 t < -COLD・かわく時期 wet < -DRY
export const COLD = 0.35, DRY = 0.4;
const yearMemo = new Map();
function yearShape(orb) { // 1年の形のまとめ（とっておく）：寒さの深さ・かわきの深さ
  let s = yearMemo.get(orb.key);
  if (!s) {
    let lo = 0, wlo = 0;
    for (let i = 0; i < 24; i++) { const c = seasonCurve(orb.planet, orb.region, (i + 0.5) / 24, orb.lat); lo = Math.min(lo, c.t); wlo = Math.min(wlo, c.wet); }
    s = { cold: -lo, dry: -wlo };
    if (yearMemo.size > 32) yearMemo.clear();
    yearMemo.set(orb.key, s);
  }
  return s;
}
// y のまわりの曲線：t・wet・day と、その動きの向き（位相 th＝0 上がりはじめ・π/2 いちばん高い・π 下がりはじめ・3π/2 いちばん低い）と大きさ A
const H = 0.01;
export function seasonState(y, orb) {
  const f = (yy) => seasonCurve(orb.planet, orb.region, frac(yy), orb.lat);
  const c = f(y), p = f(y + H), m = f(y - H);
  const st = (p.t - m.t) / (2 * H * TAU), sw = (p.wet - m.wet) / (2 * H * TAU);
  const ys = yearShape(orb);
  return {
    y, t: c.t, wet: c.wet, day: c.day, A: Math.hypot(c.t, st), th: frac(Math.atan2(c.t, st) / TAU) * TAU, Aw: Math.hypot(c.wet, sw), thw: frac(Math.atan2(c.wet, sw) / TAU) * TAU,
    harsh: (yy) => { const q = f(yy); return q.t < -COLD || q.wet < -DRY; }, dryHarsh: ys.dry > ys.cold + 0.05 && ys.dry > DRY, harshYear: ys.cold > COLD || ys.dry > DRY,
  };
}

// 季節の見た目（雪・岸の氷・色・落葉・花・落ち葉・雨季と乾季・春の子どもの時期）
const bump = (d) => { const x = Math.cos(d); return x > 0 ? x * x : 0; }; // 90度ずつの4つの山（足すと1）
const KID0 = 0.19, KID1 = 1.5 * Math.PI;
export function seasonLook(S, model) {
  // 12/12：雪と氷は 温めた分（heatBias のプラス）を引いた気温で（land/model.js の tSnow・連打しても冬は冬）
  const tT = model.tSnow ?? model.tT ?? 15, hot = (model.tempSnow ?? model.temp ?? 15) > 60, a = cl(S.A * 1.6), wet = cl(S.wet, -1, 1); // a：見た目の季節の強さ（温帯のよく傾いた星で t は ±0.5 ほど）
  const raw = [bump(S.th), bump(S.th - Math.PI / 2), bump(S.th - Math.PI), bump(S.th - 1.5 * Math.PI)], w = raw.map((x) => x * a); // 春・夏・秋・冬
  const snow = hot ? 0 : cl(-S.t * 1.8 - 0.3) * cl((34 - tT) / 20); // 雪の量は寒さの深さ（暑い窓ほど少なく・とても暑い所は雪なし）
  const ice = hot ? 0 : cl((-S.t - 0.4) * 2) * cl((26 - tT) / 18); // 寒さが深いと、水が岸から凍る
  const wslope = S.Aw > 0.05 ? Math.cos(S.thw) : 0; // 雨の動きの向き（＋ 雨季へ・－ 乾季へ）
  const veg = (model.ground?.vegNear ?? 0) > 0.08 ? 1 : 0;
  // 春の子ども：気温の上がりはじめから（雨季と乾季の方が大きい窓は、雨季のはじめから）。夏の終わり（下がりはじめ）に大きさがそろう
  const useW = S.Aw > S.A * 1.2, ph = useW ? S.thw : S.th, amp = useW ? S.Aw : S.A;
  const k = {
    y: S.y, t: S.t, day: S.day, a, snow, ice, wet,
    spring: w[0], summer: w[1], autumn: w[2], winter: w[3],
    leaf: cl(1 - cl(a * 1.2) * (raw[2] * 0.35 + raw[3]) - cl(-wet - 0.3) * 0.5), // 落葉樹の葉の量（秋にへり・冬と きびしい乾季はほとんどなし）
    flowers: cl(a * 1.6) * (raw[0] + raw[1] * 0.25) + cl(wet) * cl(wslope * 2) * 0.4, // 春の花・雨季のはじめの花
    falling: (w[2] + cl(-wet - 0.2) * cl(-wslope * 2) * 0.5) * veg,
    kid: amp > 0.2 && ph >= KID0 && ph < KID1 ? cl((ph - KID0) / (Math.PI - KID0)) : null,
    harsh: S.harsh, dryHarsh: S.dryHarsh, harshYear: S.harshYear,
  };
  const q = (x) => Math.round(x * 10);
  k.tone = [k.spring, k.summer, k.autumn, k.winter, wet].map(q).join(',');
  k.key = `${k.tone}|${q(snow)}|${q(ice)}|${q(k.leaf)}|${q(k.flowers)}`;
  return k;
}
// いちばん最近の窓の季節（ホログラムの「冬のすごし方」が、寒い時期とかわく時期のどちらがきびしいかを見る）
let last = null;
export const lastSeason = () => last;
export function seasonNow(nowMs, model, orb, fix = {}) { return (last = seasonLook(seasonState(yearAt(nowMs, model, fix), orb), model)); }
export function seasonAtMs(nowMs, model, orb, fix = {}) { return seasonLook(seasonState(yearAt(nowMs, model, fix), orb), model); }

// ---- 色：草木の色を季節で（春 若葉・夏 濃い緑・秋 暖色へ・冬 枯れ色）----
function rgb2hsl(c) {
  const r = c[0] / 255, g = c[1] / 255, b = c[2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (d < 1e-4) return [0, 0, l * 100];
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, s * 100, l * 100];
}
export function tone(c, k) {
  let [h, s, l] = rgb2hsl(c);
  const turn = (to, f) => { h += (((((to - h) % 360) + 540) % 360) - 180) * f; };
  h -= 10 * k.spring; l += 8 * k.spring; s += 10 * k.spring;
  l -= 5 * k.summer; s += 8 * k.summer;
  turn(28, 0.95 * k.autumn); s += 10 * k.autumn; l += 3 * k.autumn;
  turn(40, 0.45 * k.winter); s *= 1 - 0.6 * k.winter; l -= 6 * k.winter;
  if (k.wet > 0) { s += 12 * k.wet; l -= 3 * k.wet; } else if (k.wet < 0) { turn(45, -k.wet * 0.7); s += 22 * k.wet; l -= 5 * k.wet; } // 雨季：緑がこい／乾季：黄色く・色があせて明るく
  return hsl(h, cl(s, 0, 100), cl(l, 0, 100));
}
const SNOW = [236, 241, 250], SNOW_D = [200, 212, 234], ICE = [206, 222, 242], ICE_C = [170, 192, 222], MUD = [176, 150, 112], MUD_C = [138, 112, 82];
const FLOWERS = [[250, 246, 236], [255, 214, 80], [246, 150, 190], [190, 150, 240], [255, 150, 96]];

// ---- 地形の色（変わった時だけ）：草の色・花・雪（山のいただき → 丘 → 野）・岸から凍る水 ----
// g.cls（terrain.js）：1 遠い山・2 丘の草・3 丘の土・4 野の草・6 土・7 浜・8 いつもの雪・9 溶岩・10 水（rank＝岸からの近さ）・11 いつもの氷
function groundHist(g) {
  const h = new Uint32Array(256); let n = 0;
  for (let i = 0; i < g.cls.length; i++) { const c = g.cls[i]; if (c === 4 || c === 6 || c === 7) { h[g.rank[i]]++; n++; } }
  for (let k = 1; k < 256; k++) h[k] += h[k - 1];
  return { h, n };
}
const thrOf = (H, f) => { if (f <= 0 || !H.n) return -1; const want = f * H.n; for (let k = 0; k < 256; k++) if (H.h[k] >= want) return k; return 255; };
export const needSeasonLand = (g, k) => !!g.cls && g.seasonKey !== k.key;
export function seasonLand(g, model, k) {
  if (!needSeasonLand(g, k)) return false;
  const it = seasonLandSteps(g, model, k);
  while (!it.next().done);
  return true;
}
// 岸からの氷・干あがりの縁をゆらす（岸からの近さは横とたての近い方なので、そのままだと四角い階段になる・12/9 夜）：6×3 ドットのます目の乱数をなめらかにつないだ 0.55〜1.45 倍
function edgeJit(x, y) {
  const gx = x / 6, gy = y / 3, x0 = Math.floor(gx), y0 = Math.floor(gy), fx = gx - x0, fy = gy - y0, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash(x0, y0 * 1.3), b = hash(x0 + 1, y0 * 1.3), c = hash(x0, (y0 + 1) * 1.3), d = hash(x0 + 1, (y0 + 1) * 1.3);
  return 0.55 + 0.9 * (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy);
}
// 少しずつ（8千ドットごとに一休み・scene.js が1こま数ms ずつ進める）
export function* seasonLandSteps(g, model, k) {
  g.seasonKey = k.key;
  if (!g.alb0) g.alb0 = g.alb.slice();
  if (!g.hist) g.hist = groundHist(g);
  const n = g.W * g.H, a0 = g.alb0, al = g.alb, cls = g.cls, rank = g.rank, cache = new Map();
  const sn = k.snow ** 0.8, thr = thrOf(g.hist, sn * 0.88), hillT = sn * 0.9 * 255, farT = (sn * 0.6 + (sn > 0 ? 0.08 : 0)) * 255, iceD = k.ice * 14 * (k.iceMul || 1), dryD = (k.dry || 0) * 22; // dry：暑さの危機で海が岸から干あがる（land/crisis.js）
  const toned = k.tone !== '0,0,0,0,0';
  let smask = null;
  if (!g.snowy) g.snowy = new Uint8Array(n); else g.snowy.fill(0);
  for (let i = 0; i < n; i++) {
    if ((i & 8191) === 8191) yield;
    const c = cls[i];
    if (!c) continue;
    const o = i * 3;
    let r = a0[o], gg = a0[o + 1], b = a0[o + 2], snow = false;
    if ((c === 2 || c === 4) && toned) {
      const ck = (r << 16) | (gg << 8) | b;
      let t = cache.get(ck);
      if (!t) { t = tone([r, gg, b], k); cache.set(ck, t); }
      [r, gg, b] = t;
    }
    if (c === 4 && k.flowers > 0.03) { const x = i % g.W, y = (i / g.W) | 0, hv = hash(x, y * 1.7); if (hv < k.flowers * 0.035) [r, gg, b] = FLOWERS[Math.floor(hash(y, x) * FLOWERS.length)]; }
    if (c === 1) snow = rank[i] < farT;
    else if (c === 2 || c === 3) snow = rank[i] < hillT;
    else if (c === 4 || c === 6 || c === 7) snow = rank[i] <= thr;
    else if (c === 10 && iceD > 0 && rank[i] <= iceD * edgeJit(i % g.W, (i / g.W) | 0)) {
      if (!smask) smask = g.mask.slice();
      smask[i] = K.ICE; const x = i % g.W, y = (i / g.W) | 0;
      [r, gg, b] = hash(x * 0.7, y) < 0.06 ? ICE_C : ICE;
    } else if (c === 10 && dryD > 0 && rank[i] <= dryD * edgeJit(i % g.W, (i / g.W) | 0)) {
      if (!smask) smask = g.mask.slice();
      smask[i] = K.ICE; const x = i % g.W, y = (i / g.W) | 0;
      [r, gg, b] = hash(x * 0.9, y * 1.3) < 0.1 ? MUD_C : MUD;
    }
    if (snow) { const x = i % g.W, y = (i / g.W) | 0; [r, gg, b] = hash(x, y) < 0.14 ? SNOW_D : SNOW; g.snowy[i] = 1; }
    al[o] = r; al[o + 1] = gg; al[o + 2] = b;
  }
  g.smask = smask;
}

// ---- 絵（植物・建物）の季節の形：草木の色・落葉・雪のかさ ----
// kind：'pl'（植物・form で 草木か落葉樹か）｜'bd'（建物の屋根）｜'tr'（跡）。'' を返したら そのままの絵
const LEAFY = ['grass', 'shrub', 'sapling'], DECID = ['shrub', 'sapling'], LEAF_ROLES = [2, 3, 4];
export const SNOW_ROLE = 44;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
export function spriteSeasonKey(k, kind, form) {
  if (!k) return '';
  const q = (x) => Math.round(x * 8), sn = form === 'kelp' ? 0 : q(k.snow);
  const tn = kind === 'pl' && LEAFY.includes(form) && k.tone !== '0,0,0,0,0' ? k.tone : '';
  const lf = kind === 'pl' && DECID.includes(form) ? q(k.leaf) : 8;
  return tn || lf < 8 || sn ? `${tn}|${lf}|${sn}` : '';
}
export function seasonSprite(img, k, kind, form) {
  const n = img.pixels.length, pal = img.palette.slice(), px = img.pixels.map((r) => r.slice());
  if (kind === 'pl' && LEAFY.includes(form)) for (const r of LEAF_ROLES) if (pal[r]) pal[r] = tone(pal[r], k);
  const leaf = Math.round(k.leaf * 8) / 8;
  if (kind === 'pl' && DECID.includes(form) && leaf < 1) {
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (LEAF_ROLES.includes(px[y][x]) && BAYER[((y & 3) << 2) | (x & 3)] > leaf) px[y][x] = 0;
    // 葉が落ちたあとの、ふちの線だけの所を消す
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (px[y][x] === 1 && ![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const v = px[y + dy]?.[x + dx]; return v && v !== 1; })) px[y][x] = 0;
  }
  const sn = form === 'kelp' ? 0 : Math.round(k.snow * 8) / 8;
  if (sn > 0) {
    pal[SNOW_ROLE] = SNOW;
    const p = kind === 'bd' ? sn * 1.8 : sn * 1.5;
    for (let x = 0; x < n; x++) for (let y = n - 1; y >= 0; y--) { // 下から（上の行を変える前に見る）
      const v = px[y][x];
      if (!v || (y > 0 && px[y - 1][x])) continue; // 上が空いている所だけ（雪にした所の下は、もとの絵のまま）
      if (hash(x + 0.3, y + n) < p) px[y][x] = SNOW_ROLE; // 上が空いている所（屋根・葉の上・枝）に雪
    }
  }
  return { pixels: px, palette: pal };
}

// ---- 落ち葉（秋・ドット）：木から窓の下へ、風にゆれながら。lite の時はへらす ----
const LEAVES = [[214, 120, 40], [236, 170, 60], [190, 76, 44], [226, 200, 90]];
export function drawSeasonFx(b, k, L, t, HZ, wind, lite) {
  if (!k || k.falling < 0.05) return;
  const W = b.W, H = b.H, d = b.d, n = Math.round(30 * k.falling * (lite ? 0.35 : 1));
  for (let i = 0; i < n; i++) {
    const P = 7 + hash(i, 3) * 6, ph = (t / P + hash(i, 4)) % 1, y0 = HZ - H * 0.04 + hash(i, 5) * H * 0.28;
    const y = Math.round(y0 + ph * H * 0.32), x = Math.round((((hash(i, 6) * W + t * wind * (3 + hash(i, 7) * 3) + Math.sin(t * 2.1 + i) * 2.5) % W) + W) % W);
    if (y < 0 || y >= H) continue;
    const c = LEAVES[i % 4], a = Math.min(1, (1 - ph) * 4) * (ph < 0.06 ? ph / 0.06 : 1);
    if (a < 0.35) continue;
    const big = hash(i, 8) > 0.7 && y > HZ + H * 0.15;
    for (let j = 0; j <= (big ? 1 : 0); j++) {
      const X = x + j; if (X >= W) continue;
      const o = (y * W + X) * 4;
      for (let q = 0; q < 3; q++) d[o + q] = c[q] * (L.amb[q] + L.key[q] * 0.8);
    }
  }
}
