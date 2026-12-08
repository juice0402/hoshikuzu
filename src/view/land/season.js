// 季節（見た目だけ・セーブしない）：壁の時計の日にちから 春 → 夏 → 秋 → 冬（1つの季節＝SEASON_DAYS 日・1日＝5分）
// 季節のさいごの夜のあいだに次の季節へゆっくり移り、夜明けで なりきる。強さは窓の地域の季節の強さ（life.js の seasonOf・0＝常夏）
// 常夏の窓は季節がほぼなく、かわりに雨の多い時と少ない時で 草の色と雨だけ少し変わる
// 重さ：地形の色は「季節の見た目が変わった時だけ」ぬりなおす（seasonLand）。絵の季節の形も変わった時だけ作る（seasonSprite・呼ぶ側でとっておく）
import { DAYLEN, dayPhase, dayCount } from './sky.js';
import { hsl } from '../pixels.js';
import { K } from './terrain.js';

export const SEASON_DAYS = 1; // 1つの季節の日数（4つで1年）。12/9 しょーくん「早すぎたらちょっと戻すかも」→ ここを 2 などに
export const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ss = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const hash = (x, y) => { const h = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return h - Math.floor(h); };

// 季節の時計：idx（0 春〜3 冬）・pos（その季節の中の進み 0〜1）・y＝idx＋pos（暦）・w＝見た目の重み [春, 夏, 秋, 冬]
// fixed（?season=）：整数ならその季節で止める（季節の中の進みは時間帯から）。2.8 のような小数は、その所で止める
export function seasonAt(nowMs, model, fixed = null) {
  const phase = dayPhase(nowMs, model);
  let idx, pos, blend;
  if (fixed != null && Number.isFinite(fixed)) {
    const f = ((fixed % 4) + 4) % 4, fr = f - Math.floor(f);
    idx = Math.floor(f); pos = fr > 0 ? fr : phase;
    blend = fr > 0 ? ss(SEASON_DAYS - 1 + DAYLEN, SEASON_DAYS, fr * SEASON_DAYS) : 0;
  } else {
    const day = dayCount(nowMs, model), k = Math.floor(day / SEASON_DAYS);
    idx = ((k % 4) + 4) % 4; pos = (day - k * SEASON_DAYS + phase) / SEASON_DAYS;
    blend = ss(SEASON_DAYS - 1 + DAYLEN, SEASON_DAYS, pos * SEASON_DAYS); // さいごの夜に次の季節へ
  }
  const w = [0, 0, 0, 0];
  w[idx] = 1 - blend; w[(idx + 1) % 4] += blend;
  return { idx, pos, y: idx + pos, w, blend, fixed: fixed != null };
}

// 季節の見た目の強さ（a＝窓の地域の季節の強さ）：雪・岸の氷・色・落葉・花・落ち葉・常夏の雨季と乾季
export function seasonLook(S, a, model) {
  const [sp, su, au, wi] = S.w, tT = model.tT ?? 15, hot = (model.temp ?? 15) > 60;
  const trop = cl(1 - a * 4), wet = trop * (sp * 0.4 + su - au * 0.4 - wi);
  const cold = cl((34 - tT) / 20); // 雪の量は季節の強さで・暑い窓ほど少なく（とても暑い所は雪なし）
  const melt = S.idx === 0 ? cl(1 - S.pos * SEASON_DAYS * 3) : 0; // 春の朝のうちに のこりの雪がとける（雪どけ）
  const snow = hot ? 0 : cl(a * cold * 1.25 * (wi + sp * melt));
  const ice = a >= 0.45 && !hot ? cl(a * cl((26 - tT) / 18) * 1.6 * (wi + sp * melt * 0.6)) : 0;
  const k = {
    a, w: S.w, y: S.y, idx: S.idx, pos: S.pos, snow, ice, wet, trop,
    spring: a * sp, summer: a * su, autumn: a * au, winter: a * wi,
    leaf: 1 - cl(a * 1.2) * (au * 0.35 + wi), // 落葉樹の葉の量（秋にへり、冬はほとんどなし）
    flowers: cl(a * 1.6) * (sp + su * 0.25) + trop * Math.max(0, wet) * 0.3,
    falling: a * au * ((model.ground?.vegNear ?? 0) > 0.08 ? 1 : 0),
  };
  const q = (x) => Math.round(x * 12);
  k.tone = [k.spring, k.summer, k.autumn, k.winter, wet].map(q).join(',');
  k.key = `${k.tone}|${q(snow)}|${q(ice)}|${q(k.leaf)}|${q(k.flowers)}`;
  return k;
}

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
  if (k.wet > 0) { s += 10 * k.wet; l += 2 * k.wet; } else if (k.wet < 0) { turn(50, -k.wet * 0.12); s += 16 * k.wet; l -= 4 * k.wet; } // 乾季：色があせて明るく（色相はほとんど回さない＝緑がこくならない）
  return hsl(h, cl(s, 0, 100), cl(l, 0, 100));
}
const SNOW = [236, 241, 250], SNOW_D = [200, 212, 234], ICE = [206, 222, 242], ICE_C = [170, 192, 222];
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
export function seasonLand(g, model, k) {
  if (!g.cls || g.seasonKey === k.key) return false;
  g.seasonKey = k.key;
  if (!g.alb0) g.alb0 = g.alb.slice();
  if (!g.hist) g.hist = groundHist(g);
  const n = g.W * g.H, a0 = g.alb0, al = g.alb, cls = g.cls, rank = g.rank, cache = new Map();
  const sn = k.snow ** 0.8, thr = thrOf(g.hist, sn * 0.88), hillT = sn * 0.9 * 255, farT = (sn * 0.6 + (sn > 0 ? 0.08 : 0)) * 255, iceD = k.ice * 14;
  const toned = k.tone !== '0,0,0,0,0';
  let smask = null;
  if (!g.snowy) g.snowy = new Uint8Array(n); else g.snowy.fill(0);
  for (let i = 0; i < n; i++) {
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
    else if (c === 10 && iceD > 0 && rank[i] <= iceD) {
      if (!smask) smask = g.mask.slice();
      smask[i] = K.ICE; const x = i % g.W, y = (i / g.W) | 0;
      [r, gg, b] = hash(x * 0.7, y) < 0.06 ? ICE_C : ICE;
    }
    if (snow) { const x = i % g.W, y = (i / g.W) | 0; [r, gg, b] = hash(x, y) < 0.14 ? SNOW_D : SNOW; g.snowy[i] = 1; }
    al[o] = r; al[o + 1] = gg; al[o + 2] = b;
  }
  g.smask = smask;
  return true;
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
