// 星ごとの見た目（宇宙と地上で同じ物を使う）。色の組み合わせは見た目だけ。景色の地図とめったに出ない地形はしくみと同じ物（ルール版5・src/sim/geo.js）
//   1. 色の組み合わせ（ノーマンズスカイの考え方・毎回ガラッと変わる）：草・海・岩・空気・光る物の色相と、あざやかさ
//   2. 景色の地図5枚（マイクラの考え方・160×80＝経度×緯度）：気温・湿り気・陸か海か・平らか山か・ふしぎさ
//      気温と湿り気はしくみの値（地域の気温・湿り気・植物）に地図のゆらぎを足す。陸か海か＋平らか山か で高さ、海は水の量の高さまで
//   3. めったに出ない地形：結晶の森・巨大キノコの谷・浮かぶ岩の島・光る湖（星の運＋生まれかけのスパイスで少し出やすく・COEF.rareLook）
//   4. 窓から見る場所 spot：地図の上の1か所。めったに出ない地形がある星は、そのまん中（ふしぎさがいちばん高い所）
// key は `${seed}:${惑星の名前}`（planet.js の makePlanetArt・land/model.js と同じ）
import { makeRng } from '../core/rng.js';
import { hsl, mix } from './pixels.js';

// 景色の地図・めったに出ない地形は、しくみと同じ物（ルール版5で地域も地図から決まる・src/sim/geo.js）
export { MW, MH, RARE, lookMaps, rollRare } from '../sim/geo.js';
import { MW, MH, lookMaps, terraMaps, rollRare, latOf, colonySpot } from '../sim/geo.js';
const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const wrapH = (h) => ((h % 360) + 360) % 360;

// ---- 1. 色の組み合わせ ----
// 海・岩・空気の色相を、草の色相からどれだけ回すか（補色・近い色・三色・分かれた補色 など）
const SCHEMES = [[180, 32, 200], [45, -40, 20], [120, 240, 160], [150, 210, -30], [-60, 95, 180], [205, 150, 100], [90, 200, 260]];
const SAT = { rock: 1, ice: 0.72, mystic: 1.3 };
function makeColors(key, pv) {
  const r = makeRng('look-color', key), base = r.range(0, 360) + (pv.hue || 0), [ds, dr, da] = SCHEMES[r.int(0, SCHEMES.length - 1)];
  const j = () => r.range(-16, 16);
  const choice = SAT[pv.choice] ? pv.choice : 'rock', acc = SAT[pv.accent] ? pv.accent : null;
  const satK = acc ? SAT[choice] * 0.7 + SAT[acc] * 0.3 : SAT[choice];
  const grass = wrapH(base), sea = wrapH(base + ds + j()), rockH = wrapH(base + dr + j()), air = wrapH(base + da + j()), glow = wrapH(base + r.range(140, 220));
  const rockS = r.range(10, 26) * satK, rockL = r.range(34, 48);
  const pale = choice === 'ice' ? 0.3 : 0; // 氷の星は白っぽく
  const col = (h, s, l) => mix(hsl(h, s, l), [214, 222, 236], pale);
  return {
    grass, sea, rockH, air, glow, satK, mystic: choice === 'mystic' || acc === 'mystic',
    skyK: r.range(0.35, 0.8), // 空の色相をどれだけ星の色に回すか
    soil: col(rockH, rockS + 8, rockL - 6), stone: col(rockH, rockS, rockL + 6), peak: col(rockH, rockS * 0.5, 72), sand: col(rockH + 25, 34 * satK, 66),
    glowCol: hsl(glow, 88, 64), capH: wrapH(glow + r.pick([-40, 0, 40, 180])),
  };
}

// 色の色相だけを hue へ k の分だけ回す（あざやかさと見た目の明るさは残す＝灰色にもまぶしくもならない）
export function tintHue(c, hue, k) {
  const [r, g, b] = c.map((v) => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (d < 1e-4 || k <= 0) return c;
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60;
  const dh = ((((hue - h) % 360) + 540) % 360) - 180;
  const o = hsl(h + dh * k, Math.min(100, s * 100), l * 100), lum = (q) => 0.3 * q[0] + 0.59 * q[1] + 0.11 * q[2], f = Math.min(1.25, lum(c) / Math.max(1, lum(o)));
  return o.map((v) => Math.min(255, Math.round(v * f))); // 明るさ（見た目の）は前のまま＝緑や黄色がまぶしくならない
}

// まとめ：惑星（view の planet）と key から、色・地図・めったに出ない地形・窓の場所
let lookKey = '', lookMemo = null;
export function planetLook(pv, key) {
  const mk = `${key}|${pv.choice}|${pv.accent}|${(pv.spices || []).join(',')}|${(pv.moons || []).length}|${pv.hue || 0}|${pv.terra?.v || 0}|${pv.under ? 1 : 0}`;
  if (mk === lookKey) return lookMemo;
  const maps = terraMaps(key, pv.terra), rare = rollRare(key, pv); // ルール版6：地形の変わった分も重ねる
  lookMemo = { key, mk, maps, colors: makeColors(key, pv), rare, spot: colonySpot({ key, rare, terra: pv.terra, oceanFrac: pv.oceanFrac, under: pv.under }).i }; // ルール版9：窓の場所はしくみの colonySpot（海の底のコロニーもある）
  lookKey = mk;
  return lookMemo;
}
// できあがった星だけ、めったに出ない地形を見せる（生まれかけの間はスパイスで変わるため）
export const rareShown = (look, pv) => (pv.forming == null ? look.rare : null);

// 地域の気温と植物（赤道 r2・温帯 r1・極地 r0）を緯度でなめらかにつなぐ
export function regionsOf(pv) {
  const R = {};
  for (const g of pv.regions || []) R[g.id] = g;
  const t = (id, d) => R[id]?.temperature ?? pv.temperature + d, p = (id) => R[id]?.plant ?? pv.plant ?? 0;
  return { tP: t('r0', -30), tT: t('r1', 0), tE: t('r2', 14), pP: p('r0'), pT: p('r1'), pE: p('r2') };
}
const band = (lat, e, t, p) => (lat < 0.45 ? e + (t - e) * (lat / 0.45) : t + (p - t) * Math.min(1, (lat - 0.45) / 0.45));
// 地図の1か所の気温・湿り気・植物の量（above：海から上の高さ 0〜1）
export function climateAt(look, pv, reg, i, above) {
  const M = look.maps, lat = latOf(Math.floor(i / MW)), near = above < 0.12 ? (0.12 - above) / 0.12 : 0;
  const T = band(lat, reg.tE, reg.tT, reg.tP) + (M.temp[i] - 0.5) * 10 - above * 8;
  const hum = cl(pv.humidity * 0.85 + (M.hum[i] - 0.5) * 0.55 + near * 0.15);
  const plant = cl(band(lat, reg.pE, reg.pT, reg.pP) * (0.55 + 0.9 * hum));
  return { lat, T, hum, plant, ero: M.ero[i], weird: M.weird[i] };
}
// 水の量 → 海の高さ（地図の高さの何割まで海か）
export const seaLevel = (look, pv) => (pv.liquidCover < 0.01 ? -1 : look.maps.elevS[Math.min(MW * MH - 1, Math.floor(Math.min(0.97, pv.liquidCover) * MW * MH))]);
