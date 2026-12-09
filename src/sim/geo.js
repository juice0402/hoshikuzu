// 星の地理（ルール版5）：景色の地図5枚と、地図から決まる地域。しくみ（world.js）と見た目（src/view/look.js）で同じ物
//   景色の地図（マイクラの考え方・160×80＝経度×緯度）：気温・湿り気・陸か海か・平らか山か・ふしぎさ。key は `${seed}:${惑星の名前}`
//   めったに出ない地形：結晶の森・巨大キノコの谷・浮かぶ岩の島・光る湖（星の運＋生まれかけのスパイスで少し出やすく）
//   地域（ルール版5）：地図の1マスごとに 緯度（極地・温帯・赤道）× 陸・岸 ＋ 浅い海・深い海 ＋ めったに出ない地形 をわりあて、
//     面積（緯度で小さくなる）・平均の緯度・地図の気温と湿り気のくせ・海からの高さを数える。水の量で海の高さが変わる＝岸と海の広さも変わる
import { makeRng, clamp } from '../core/rng.js';
import { makeNoise } from '../core/noise.js';
import { COEF } from './params.js';

export const MW = 160, MH = 80;
export const RARE = { crystalForest: '結晶の森', mushroomValley: '巨大キノコの谷', floatRocks: '浮かぶ岩の島', glowLake: '光る湖' };
export const latOf = (v) => Math.abs((v + 0.5) / MH - 0.5) * 2; // 0 赤道 … 1 極

// ---- 景色の地図（惑星ごとに1回）----
const mapMemo = new Map();
function rank(a) { // 値 → 順位（0〜1）。しきい値を「何割」で決められる
  const s = Float32Array.from(a).sort(), out = new Float32Array(a.length), n = s.length;
  for (let i = 0; i < n; i++) { let lo = 0, hi = n - 1; const x = a[i]; while (lo < hi) { const m = (lo + hi) >> 1; if (s[m] < x) lo = m + 1; else hi = m; } out[i] = lo / (n - 1); }
  return out;
}
export function lookMaps(key) {
  if (mapMemo.has(key)) return mapMemo.get(key);
  const n = MW * MH, nC = makeNoise(`${key}:cont`, 4), nE = makeNoise(`${key}:ero`, 3), nD = makeNoise(`${key}:h`, 5);
  const nT = makeNoise(`${key}:temp`, 3), nH = makeNoise(`${key}:hum`, 3), nW = makeNoise(`${key}:weird`, 2);
  const cont = new Float32Array(n), ero = new Float32Array(n), temp = new Float32Array(n), hum = new Float32Array(n), weird = new Float32Array(n), elev = new Float32Array(n);
  for (let v = 0; v < MH; v++) for (let u = 0; u < MW; u++) {
    const i = v * MW + u, uu = (u + 0.5) / MW, vv = (v + 0.5) / MH;
    cont[i] = nC(uu, vv); ero[i] = nE(uu, vv); temp[i] = nT(uu, vv); hum[i] = nH(uu, vv); weird[i] = nW(uu, vv);
    elev[i] = nD(uu, vv); // あとで 陸か海か と 平らか山か でまとめる
  }
  const m = { cont: rank(cont), ero: rank(ero), temp: rank(temp), hum: rank(hum), weird: rank(weird) };
  // 高さ＝陸か海か（大きな形）＋ でこぼこ（平らな所ほど小さい）
  for (let i = 0; i < n; i++) elev[i] = m.cont[i] + (elev[i] - 0.5) * 2 * 0.42 * (0.3 + 0.7 * (1 - m.ero[i])); // 山の多い所ほど岸がぎざぎざ
  m.elev = elev; m.elevS = Float32Array.from(elev).sort();
  // 窓から見る場所：温帯の、まわりの高さが星ごとに少しちがう所（水がふえると海が近づく）
  const r = makeRng('look-spot', key), target = m.elevS[Math.floor(r.range(0.4, 0.62) * (n - 1))];
  let best = -1, bs = -Infinity, rbest = -1, rs = -Infinity;
  const landish = m.elevS[Math.floor(0.45 * (n - 1))];
  for (let v = 0; v < MH; v++) for (let u = 0; u < MW; u++) {
    const i = v * MW + u, lat = latOf(v);
    if (lat > 0.15 && lat < 0.62) { const s = -Math.abs(elev[i] - target) * 8 - Math.abs(lat - 0.4) * 0.5; if (s > bs) { bs = s; best = i; } }
    if (lat > 0.12 && lat < 0.68 && elev[i] >= landish && m.weird[i] > rs) { rs = m.weird[i]; rbest = i; }
  }
  m.spot = best; m.rareSpot = rbest >= 0 ? rbest : best;
  if (mapMemo.size > 6) mapMemo.clear();
  mapMemo.set(key, m);
  return m;
}

// ---- 地形の変化（ルール版6）：低い解像度（TW×TH）の「高さの変わった分」を、もとの地図に重ねる ----
// 窓から見る場所とめったに出ない地形のまん中は、もとの地図のまま（同じ星を見ている感じを残す）
export const TW = 32, TH = 16;
const terraMemo = new Map();
export function terraAt(d, u, v) { // 地図の1マス（u,v）での変わった分（なめらかにつなぐ）
  const x = ((u + 0.5) / MW) * TW - 0.5, y = Math.max(0, Math.min(TH - 1.001, ((v + 0.5) / MH) * TH - 0.5));
  let i = Math.floor(x); const j = Math.floor(y), fx = x - i, fy = y - j;
  i = ((i % TW) + TW) % TW; const i1 = (i + 1) % TW;
  const a = d[j * TW + i] + (d[j * TW + i1] - d[j * TW + i]) * fx, b = d[(j + 1) * TW + i] + (d[(j + 1) * TW + i1] - d[(j + 1) * TW + i]) * fx;
  return a + (b - a) * fy;
}
export function terraMaps(key, terra) {
  const base = lookMaps(key);
  if (!terra || !terra.d || !terra.v) return base;
  const mk = `${key}|${terra.v}`;
  if (terraMemo.has(mk)) return terraMemo.get(mk);
  const elev = new Float32Array(MW * MH);
  for (let v = 0; v < MH; v++) for (let u = 0; u < MW; u++) elev[v * MW + u] = base.elev[v * MW + u] + terraAt(terra.d, u, v);
  const m = { ...base, elev, elevS: Float32Array.from(elev).sort(), elevR: undefined, terraV: terra.v };
  if (terraMemo.size > 4) terraMemo.clear();
  terraMemo.set(mk, m);
  return m;
}
// もとの地図の、低い解像度の平均の高さ（地形の変化の計算用）
const lowMemo = new Map();
export function lowElev(key) {
  if (lowMemo.has(key)) return lowMemo.get(key);
  const m = lookMaps(key), out = new Float32Array(TW * TH), n = new Float32Array(TW * TH);
  for (let v = 0; v < MH; v++) for (let u = 0; u < MW; u++) { const k = Math.floor((v / MH) * TH) * TW + Math.floor((u / MW) * TW); out[k] += m.elev[v * MW + u]; n[k]++; }
  for (let k = 0; k < out.length; k++) out[k] /= n[k];
  if (lowMemo.size > 6) lowMemo.clear();
  lowMemo.set(key, out);
  return out;
}

// ---- めったに出ない地形 ----
// 星の運（seed と名前）で1回ふる。スパイスと材料で、それぞれ少し出やすく（上限 rareLookMax 倍）。pv は惑星（しくみの p でも view の planet でも）
export function rollRare(key, pv) {
  const sp = pv.spices || [], cnt = (k) => Math.min(3, sp.filter((x) => x === k).length), has = (m) => pv.choice === m || pv.accent === m;
  const w = {
    crystalForest: 1 + (has('mystic') ? 0.8 : 0) + cnt('impact') * 0.3, // 衝突のかけら・ふしぎな石が結晶になる
    mushroomValley: 1 + cnt('volcano') * 0.3 + (cnt('comet') && cnt('volcano') ? 0.4 : 0), // 湯気とあたたかい土
    floatRocks: 1 + Math.min(3, (pv.moons || []).length) * 0.35 + (has('mystic') ? 0.3 : 0), // 月の引き合いで岩が浮く
    glowLake: 1 + cnt('comet') * 0.35 + (has('mystic') ? 0.4 : 0), // 彗星の水とふしぎな石
  };
  const x = makeRng('look-rare', key).next();
  let acc = 0;
  for (const k of Object.keys(RARE)) { acc += COEF.rareLook * Math.min(COEF.rareLookMax, w[k]); if (x < acc) return k; }
  return null;
}

// ---- 地域（ルール版5）----
// r0〜r2 陸（極地・温帯・赤道）・r3 浅い海・r4〜r6 岸（極地・温帯・赤道）・r7 深い海・r8 めったに出ない地形（ある星だけ）
export const LAND = { p: 'r0', t: 'r1', e: 'r2' }, COAST = { p: 'r4', t: 'r5', e: 'r6' };
const bandOf = (lat) => (lat < 0.3 ? 'e' : lat < 0.66 ? 't' : 'p');
const elevRank = (m) => m.elevR || (m.elevR = rank(m.elev));
// めったに出ない地形のマス：そのまん中（ふしぎさのいちばん高い所）の近くの、ふしぎさの高い陸
function isRareCell(m, i, q, er) {
  const c = m.rareSpot, du = Math.abs((i % MW) - (c % MW)), dv = Math.abs(Math.floor(i / MW) - Math.floor(c / MW));
  return Math.min(du, MW - du) <= 14 && dv <= 9 && m.weird[i] >= 0.9 && er[i] >= q;
}
// 1マスの地域。q：海の割合（水の高さ）
export function regionAt(m, i, oceanFrac, rare = null) {
  const q = Math.round(clamp(oceanFrac, 0, 0.95) * 200) / 200, er = elevRank(m), lat = latOf(Math.floor(i / MW)), band = bandOf(lat);
  if (er[i] < q) return er[i] < q * 0.5 ? 'r7' : 'r3';
  if (rare && isRareCell(m, i, q, er)) return 'r8';
  return er[i] < q + 0.1 * clamp(q / 0.15, 0, 1) ? COAST[band] : LAND[band];
}
export const rareBandOf = (m) => bandOf(latOf(Math.floor(m.rareSpot / MW)));
// ルール版9：コロニーの場所（窓から見る場所・しくみと見た目で同じ）。p＝{ key, rare, terra, oceanFrac, under }（しくみの惑星でも view の惑星でもよい）
//   ふつうは温帯の陸のそば（めったに出ない地形のある星はそのまん中）。under（陸がほとんどない星・生まれ変わりで海に降りた時）は海の底＝温帯のいちばん深い所
//   かえす物：{ i 地図のマス, x, y, region 地域, under }。保管庫の「コロニーのまわり」はこの region
export function colonySpot(p) {
  if (!p?.key) return null;
  const base = lookMaps(p.key);
  let i;
  if (p.under) {
    if (base.seaSpot == null) { let best = -1, lo = Infinity; for (let v = 0; v < MH; v++) { const lat = latOf(v); if (lat <= 0.15 || lat >= 0.62) continue; for (let u = 0; u < MW; u++) { const k = v * MW + u; if (base.elev[k] < lo) { lo = base.elev[k]; best = k; } } } base.seaSpot = best; }
    i = base.seaSpot;
  } else i = p.rare ? base.rareSpot : base.spot;
  const m = terraMaps(p.key, p.terra || null);
  return { i, x: i % MW, y: Math.floor(i / MW), region: regionAt(m, i, p.oceanFrac ?? 0.5, p.rare || null), under: !!p.under };
}

// 地域ごとの面積（合計1）と、平均の緯度 lat・地図の気温のくせ tN・湿り気のくせ hN・海からの高さ above
const geoMemo = new Map();
const DEF_LAT = { r0: 0.8, r1: 0.47, r2: 0.15, r3: 0.45, r4: 0.8, r5: 0.47, r6: 0.15, r7: 0.45, r8: 0.4 };
export function regionGeo(key, oceanFrac, rare = null, terra = null) {
  const q = Math.round(clamp(oceanFrac, 0, 0.95) * 200) / 200, mk = `${key}|${q}|${rare || ''}|${terra?.v || 0}`;
  if (geoMemo.has(mk)) return geoMemo.get(mk);
  const m = terraMaps(key, terra), er = elevRank(m), acc = {}, coastW = 0.1 * clamp(q / 0.15, 0, 1);
  let W = 0;
  for (let v = 0; v < MH; v++) {
    const lat = latOf(v), w = Math.cos((lat * Math.PI) / 2), band = bandOf(lat);
    for (let u = 0; u < MW; u++) {
      const i = v * MW + u, e = er[i];
      const id = e < q ? (e < q * 0.5 ? 'r7' : 'r3') : rare && isRareCell(m, i, q, er) ? 'r8' : e < q + coastW ? COAST[band] : LAND[band];
      const a = acc[id] || (acc[id] = { w: 0, lat: 0, tN: 0, hN: 0, above: 0 });
      a.w += w; a.lat += lat * w; a.tN += (m.temp[i] - 0.5) * w; a.hN += (m.hum[i] - 0.5) * w; a.above += (e >= q ? (e - q) / Math.max(0.05, 1 - q) : 0) * w;
      W += w;
    }
  }
  const area = {}, stat = {};
  for (const id of ['r0', 'r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7', ...(rare ? ['r8'] : [])]) {
    const a = acc[id];
    area[id] = Math.max(0.0005, a ? a.w / W : 0);
    stat[id] = a && a.w > 0 ? { lat: a.lat / a.w, tN: a.tN / a.w, hN: a.hN / a.w, above: a.above / a.w } : { lat: DEF_LAT[id], tN: 0, hN: 0, above: 0.2 };
  }
  const out = { area, stat, q };
  if (geoMemo.size > 96) geoMemo.clear();
  geoMemo.set(mk, out);
  return out;
}
