// 自然のできごと（ルール版7・長い時間の検証から）：できあがった星でも、めったに彗星・小惑星・大きな噴火が起きる。
// 星（太陽）の明るさがとてもゆっくりうねる（氷の時代と暑い時代）。どれも「起こすできごと」ではなく、1 tick あたりの確率と量の法則
//   ＝通常と放置で同じ（per で k tick ぶんの確率）。数百〜数千時間たっても、星が1つのつりあいで止まらず、絶滅と再発展がくり返される
import { COEF, NEIGHBORS } from './params.js';
import { makeRng, clamp } from '../core/rng.js';
import { addEvent } from './events.js';
import { traits } from './genome.js';

const r3 = (v) => Math.round(v * 1000) / 1000, r6 = (v) => Math.round(v * 1e6) / 1e6;
const formed = (p) => p.formStart == null || p.cooled; // 生まれかけでない（前の星・すぐできた星もふくむ）

// 星の明るさのうねり（1 がもとの明るさ）。うねりの向きは星ごと（seed）
export function starSwing(s, p, tick) {
  if (!formed(p)) return 1;
  if (p.lumPhase == null) p.lumPhase = r3(makeRng('star', s.seed).range(0, Math.PI * 2));
  return 1 + COEF.starSwing * Math.sin(((tick - (p.formedAt ?? 0)) * Math.PI * 2) / COEF.starCycle + p.lumPhase);
}

// 明るさを今のうねりに合わせる（もとの明るさは lum0 にとっておく）
export function applyStar(s, p) {
  if (!formed(p)) return;
  if (p.lum0 == null) p.lum0 = p.luminosity;
  p.luminosity = r6(p.lum0 * starSwing(s, p, s.tick) * (1 + (p.sunBoost || 0))); // ルール版9：太陽がまぶしくなる危機
}

// めったに起きる自然のできごと。per(rate)＝k tick のあいだに1度でも起きる確率
export function nature(s, p, k, per) {
  if (!formed(p) || s.tick - (p.formedAt ?? 0) < COEF.natStart) return null; // はじめの時間は、遊ぶ人の選んだ星のまま
  const R = makeRng('nature', s.seed, s.tick);
  for (const [type, rate] of [['impact', COEF.natImpact], ['volcano', COEF.natVolcano], ['comet', COEF.natComet]]) {
    if (!R.chance(per(rate))) continue;
    const sev = R.range(0.35, 1), seen = p.natural || (p.natural = {});
    const first = !seen[type];
    seen[type] = (seen[type] || 0) + 1;
    if (type === 'comet') { // 水と、こおった粒（窒素）が空から
      p.water = r6(clamp(p.water + 0.04 * sev, 0, 2));
      p.nitrogen = r6(p.nitrogen + 0.015 * sev);
    } else if (type === 'volcano') { // 大きな噴火：灰で少し冷え、のちに二酸化炭素であたたかく・陸の土がゆたかに・まわりの命がへる
      p.co2 = r6(p.co2 + 0.07 * sev);
      p.heatBias = r3(clamp(p.heatBias - 4 * sev, -COEF.heatBiasMax, COEF.heatBiasMax));
      p.regions.forEach((g) => { if (!g.ocean) g.nutrient = r6(clamp(g.nutrient + 0.06 * sev, 0, 1)); });
      hit(s, p, (t, g) => (g.ocean ? 0.05 : 0.25) * sev);
    } else { // 小惑星：長い冬（大きな体ほど生きのこりにくい）・陸の草が枯れる・山がけわしく
      p.heatBias = r3(clamp(p.heatBias - 10 * sev, -COEF.heatBiasMax, COEF.heatBiasMax));
      p.rugged = r3(clamp((p.rugged || 0) + 0.03 * sev, 0, 1));
      p.regions.forEach((g) => { if (!g.ocean) { const lost = g.plantBiomass * 0.5 * sev; g.plantBiomass = r6(g.plantBiomass - lost); g.detritus = r6(clamp((g.detritus || 0) + lost * 0.5, 0, 1)); } });
      hit(s, p, (t, g) => sev * (g.kind === 'deep' ? 0.05 : g.ocean ? 0.15 + 0.25 * t.size : 0.3 + 0.55 * t.size) * (1 - 0.35 * (t.defense || 0)));
    }
    addEvent(s, type, 'p0', { natural: true, sev: r3(sev) }, first || sev > 0.9);
    return type; // 1つの歩で1つまで
  }
  return null;
}

// できごとで命がへる（系統×地域ごとに、体で生きのこりやすさがちがう）
function hit(s, p, rateOf) {
  for (const L of s.lineages) {
    if (L.extinct) continue;
    const t = traits(L.genome);
    for (const g of p.regions) {
      const P = L.pops[g.id];
      if (!P) continue;
      const die = clamp(rateOf(t, g), 0, 0.95);
      L.pops[g.id] = r3(P * (1 - die));
      g.detritus = r6(clamp((g.detritus || 0) + P * die * COEF.corpse, 0, 1));
    }
  }
}

// ---- 季節（ルール版8）：しくみでは、地域ごとの「1年の形のまとめ」（seasonStats）と、それに合わせた生き方の進化 ----
//   季節の形：軸の傾き・軌道のゆがみ（ecc・peri）・地域の緯度と場所から（下の seasonCurve）。傾きもゆがみもない星は季節なし
//   冬のきびしさ W・乾季のきびしさ D・白夜と極夜（1 tick＝1万年なので、季節の効きは毎 tick の平均として出生と死に入る）
//   冬のすごし方（genome.js の traits.winter）：stay そのまま・sleep ねむる（冬ごもり・夏眠）・migrate 渡る。決めるのは法則だけ（どの系統がどうなるかは決めない）
const kindOf = (g) => g.kind || (g.ocean ? 'sea' : 'land');
const bandOf = (g) => g.band || (g.id === 'r0' ? 'p' : g.id === 'r2' ? 'e' : 't');

// ---- 季節の形（12/9）：1年の動きを、星の傾き・軌道のゆがみ・緯度から決める（しくみと窓で同じ物）----
//   しょーくん「自転軸とか環境によっては四季がないこともあるんじゃないかな」→ 季節の形も星から生まれる
//   o＝{ tilt 度, ecc 軌道のゆがみ 0〜0.6, peri 太陽にいちばん近い時期 0〜1 }（しくみの惑星でも、view の惑星でもよい）
//   y＝1年の中の位置 0〜1（0 春のはじめ・0.25 夏至・0.5 秋のはじめ・0.75 冬至）・lat＝緯度 0 赤道〜1 極
//   かえす物：t 気温の動き（-1 寒い〜0 季節なし〜1 暑い）・wet 雨の動き（-1 かわく〜1 雨が多い）・day 昼の長さ（0 極夜・0.5 ふつう・1 白夜）
//   傾き0・ゆがみ0の星は季節なし。傾きは極ほど強い季節と白夜・極夜、低い緯度では雨季と乾季（赤道は年に2回）。
//   ゆがみは星ぜんたいが同じ時に暑い・寒い（太陽に近い時期は短く暑く、遠い時期は長く寒い）
const LAT0 = { p: 0.8, t: 0.47, e: 0.15 };
export const latOfBand = (g) => LAT0[bandOf(g)] ?? 0.47;
export function seasonCurve(o, g, y, lat = latOfBand(g)) {
  const tilt = clamp(o.tilt || 0, 0, 90), e = clamp(o.ecc || 0, 0, 0.6), k = COEF.seasonKind[kindOf(g)] ?? 1, L = clamp(lat, 0, 1);
  const s = Math.sin(2 * Math.PI * y), dec = ((tilt * Math.PI) / 180) * s; // 太陽の通り道のずれ（赤緯）
  const c = -Math.tan((L * Math.PI) / 2) * Math.tan(dec); // 緯度の角度＝lat×90度（地球くらいの傾きなら、白夜と極夜は lat 0.74 より上だけ）
  const day = c <= -1 ? 1 : c >= 1 ? 0 : Math.acos(c) / Math.PI;
  const tiltT = clamp(tilt / COEF.seasonTilt, 0, 1.5) * (0.1 + 0.9 * L ** 1.2) * s; // 地球くらいの傾きで、温帯にはっきりした四季・極は強く・赤道は弱く
  const u = y - (o.peri || 0), th = 2 * Math.PI * u + 2 * e * Math.sin(2 * Math.PI * u); // 太陽に近い所は速く通りすぎる
  const eccT = clamp(e / COEF.seasonEcc, 0, 1.5) * Math.cos(th);
  const t = clamp((tiltT + eccT) * k, -1.5, 1.5);
  const low = Math.max(0, 1 - L / 0.5), eq = clamp(1 - L / 0.15, 0, 1); // 低い緯度ほど雨季と乾季・赤道は年に2回
  const tw = clamp(tilt / COEF.seasonTilt, 0, 1.2) * low * (eq * Math.cos(4 * Math.PI * y) + (1 - eq) * s);
  const wet = clamp(tw + 0.5 * eccT * low, -1, 1);
  return { t, wet, day };
}
// 1年の形のまとめ（48か所で見る）：amp 季節の強さ・winter 寒い時期の長さ・harsh 寒さの深さ・wet 雨季と乾季の強さ・dry かわく時期の長さ・polar 白夜か極夜の長さ（どれも 0〜1）
export function seasonStats(o, g, lat = latOfBand(g)) {
  const N = 48;
  let lo = Infinity, hi = -Infinity, wlo = Infinity, whi = -Infinity, cold = 0, harsh = 0, dry = 0, polar = 0;
  for (let i = 0; i < N; i++) {
    const c = seasonCurve(o, g, (i + 0.5) / N, lat);
    lo = Math.min(lo, c.t); hi = Math.max(hi, c.t); wlo = Math.min(wlo, c.wet); whi = Math.max(whi, c.wet);
    if (c.t < -0.3) cold++;
    harsh += Math.max(0, -c.t);
    if (c.wet < -0.3) dry++;
    if (c.day >= 1 || c.day <= 0) polar++;
  }
  return { amp: r3(clamp((hi - lo) / 2, 0, 1)), winter: r3(cold / N), harsh: r3(harsh / N), wet: r3(clamp((whi - wlo) / 2, 0, 1)), dry: r3(dry / N), polar: r3(polar / N) };
}
// 地域の季節の強さ（0〜1）：季節の形の強さ。傾きもゆがみもない星は0（季節なし）
export function seasonAmp(p, g, lat) { return seasonStats(p, g, lat).amp; }
// 季節の形のまとめは、同じ 傾き・ゆがみ・近い時期・場所・緯度 なら同じなので、とっておいて使いまわす（緯度は 0.001 にまるめて計算＝とってあってもなくても同じ値）
const STATS = new Map();
function statsOf(p, g, lat) {
  const L = Math.round(clamp(lat, 0, 1) * 1000) / 1000, key = `${p.tilt || 0}|${p.ecc || 0}|${p.peri || 0}|${kindOf(g)}|${L}`;
  let st = STATS.get(key);
  if (!st) { if (STATS.size > 4000) STATS.clear(); st = seasonStats(p, g, L); STATS.set(key, st); }
  return st;
}
// 地域の緯度：景色の地図の平均の緯度（無い時は帯から）
export const regionLat = (g, geo) => geo?.stat?.[g.id]?.lat ?? latOfBand(g);

// 軌道のゆがみ（12/9）：ecc 0〜eccMax（ほとんどは小さく・まれに大きい）・peri 太陽にいちばん近い時期 0〜1。星の key（seed と名前）から決まる
//   生まれかけのスパイスで変わる（衝突で大きく・彗星で少し・world.js の spice）。前のセーブの星にも同じ値を足す
export function orbitOf(key) {
  const r = makeRng('orbit', key);
  const ecc = r.chance(COEF.eccRare) ? r.range(0.12, COEF.eccMax) : r.next() ** 4 * 0.05;
  return { ecc: r3(ecc), peri: r3(r.next()) };
}
// 自然の軸の傾き（度・12/9）：2割ほどはほぼ0（季節なし）・多くは 10〜35度・まれに大きい。星の key から決まる
//   生まれかけの「かたむける」は、ここから足す。前のセーブで傾きのない星（null）にも同じ値を足す
export function tiltOf(key) {
  const r = makeRng('tilt0', key), u = r.next();
  return r3(u < COEF.tiltFlat ? r.range(0, 1.5) : u < 1 - COEF.tiltBig ? r.range(10, 35) : r.range(40, 70));
}

// 冬の寒さ（0〜1）と、冬のいちばん寒い気温のめやす
export const coldOf = (g) => clamp((COEF.winterWarm - g.temperature) / COEF.winterSpan, 0, 1);
export const winterTemp = (g, amp) => g.temperature - amp * COEF.winterDrop;
// 地域ごとの季節（1歩のはじめに1回）：r[id]＝{ amp 季節の強さ・W 冬のきびしさ・D 乾季のきびしさ・S＝W＋D・polar 白夜と極夜・wet 雨季と乾季の強さ・lat 緯度・shape 季節の形のまとめ }
//   冬のきびしさ W＝（季節の強さ・寒い時期の長さ・寒さの深さ）×その地域の冬の寒さ。乾季 D＝かわく時期の長さ×雨の動きの強さ（海の中は0）
//   amp・S・wet は地域ごとの表でも（ecology.js の relations）
export function seasonMap(p, d = null) {
  const geo = d ? d.geo : null, out = { r: {}, amp: {}, S: {}, wet: {} }, warm = Math.max(0, p.heatBias || 0) * COEF.winterKeep; // ルール版16：温めた分は冬の寒さに入れない
  for (const g of p.regions) {
    const lat = regionLat(g, geo), st = statsOf(p, g, lat), k = kindOf(g);
    const cold = clamp((COEF.winterWarm - (g.temperature - warm - st.harsh * COEF.winterDrop)) / COEF.winterSpan, 0, 1);
    const W = r3(clamp(COEF.winterAmp * st.amp + COEF.winterLen * st.winter + COEF.winterHarsh * st.harsh, 0, 1) * cold);
    const D = k === 'sea' || k === 'deep' ? 0 : r3(clamp(st.dry * st.wet * COEF.dryK, 0, 1));
    out.r[g.id] = { amp: st.amp, W, D, S: r3(Math.min(1, W + D)), polar: st.polar, wet: st.wet, lat: r3(lat), shape: st };
    out.amp[g.id] = st.amp; out.S[g.id] = out.r[g.id].S; out.wet[g.id] = st.wet;
  }
  return out;
}
// 星ぜんたいの季節の強さ（地域の面積でならす）。sea は seasonMap の結果（なければ帯の緯度で）
export function planetSeason(p, area, sea = null) {
  let a = 0, w = 0;
  for (const g of p.regions) { const x = area?.[g.id] ?? 0; a += (sea ? sea.r[g.id].amp : statsOf(p, g, latOfBand(g)).amp) * x; w += x; }
  return r3(w > 0 ? a / w : 0);
}
// 星の季節のかたち（シェアの特徴・星ぜんたいで1つ。季節が目に見える陸・岸を面積でならす。陸のない星は海で）
//   'none' 季節なし｜'orbit' ゆがみで星ぜんたいが同時に暑い・寒い｜'polar' 白夜と極夜が広い｜'wetdry' 冬より乾季がきびしい（雨季と乾季が主）｜'four' はっきりした四季｜'mild' おだやか
export function seasonKindOf(p, area, sea) {
  const sum = (land) => {
    const o = { A: 0, Wt: 0, W: 0, D: 0, P: 0, w: 0 };
    for (const g of p.regions) {
      const k = kindOf(g), x = (land ? k === 'land' || k === 'coast' || k === 'rare' : k === 'sea') ? area?.[g.id] ?? 0 : 0, r = sea.r[g.id];
      if (x <= 0) continue;
      o.A += r.amp * x; o.Wt += r.wet * x; o.W += r.W * x; o.D += r.D * x; o.P += r.polar * x; o.w += x;
    }
    for (const k of ['A', 'Wt', 'W', 'D', 'P']) o[k] = o.w > 0 ? o[k] / o.w : 0;
    return o;
  };
  let o = sum(true);
  if (o.w < 0.02) o = sum(false);
  const E = (p.ecc || 0) / COEF.seasonEcc, T = (p.tilt || 0) / COEF.seasonTilt;
  if (o.A < 0.06 && o.Wt < 0.08) return 'none';
  if (E >= T && (E >= 0.5 || o.A >= 0.15)) return 'orbit'; // 季節のもとが傾きよりゆがみ
  if (o.P >= 0.18) return 'polar'; // 白夜と極夜が極だけでなく広い所に（地球くらいの傾きでは極だけなので、ここには入らない）
  if (o.D > 1.5 * o.W && o.Wt >= 0.15) return 'wetdry'; // あたたかい星：冬より乾季がずっときびしい
  return o.A >= 0.18 ? 'four' : 'mild';
}

// 系統×地域の季節の効き方（1 tick あたり）。sea＝seasonMap の r[id]
//   die：死ぬ割合に足す・birth：出生にかける・out：となりへ流れる割合・to：流れる先
//   refuge：となりのうち、住めて季節のいちばんおだやかな地域 { id, S }（なければ null）
//   季節のない所では、ねむる・渡るはコストだけ（進化しにくい）
export function winterFx(g, t, reg, sea, refuge) {
  const fx = { die: 0, birth: 1, out: 0, to: null };
  const way = t.winter, W = sea.W || 0, D = sea.D || 0, S = W + D, pol = sea.polar || 0;
  if (pol > 0) { fx.die = COEF.polarPhoto * pol * t.photo; fx.birth = 1 + COEF.polarEye * pol * t.detect; } // 白夜と極夜：光合成する命は極夜に弱い・目の大きい命は少し強い
  if (way === 'sleep') fx.birth *= 1 - COEF.sleepBirth * (S + COEF.wayIdle) * (0.4 + 0.6 * t.hibernate); // 動ける季節が短い（季節がなくても少し重い）
  if (S <= 0) { if (way === 'migrate') fx.die += COEF.migrateCost * COEF.wayIdle; return fx; }
  // そのまま冬をこす：寒さに強くないほど減る（大きな体は少しまし）・草を食べる命は冬と乾季の食べ物不足でさらに
  const weak = clamp((g.tempCenter - 0.5 * g.tempWidth * (0.85 + 0.3 * t.size) - winterTemp(reg, sea.amp || 0)) / 20, 0, 1);
  let die = (W > 0 ? COEF.winterDeath * W * (0.35 + 0.65 * weak) + COEF.winterFood * W * (1 - t.meat) * (1 - 0.5 * t.photo) : 0) + COEF.dryFood * D * (1 - t.meat) * (1 - 0.5 * t.photo);
  if (way === 'sleep') die *= 1 - COEF.sleepSave * (0.4 + 0.6 * t.hibernate); // 冬ごもり・夏眠
  else if (way === 'migrate') { // 渡る：あたたかい所・雨のある所を追う
    const k = (0.4 + 0.6 * t.roam) * t.move;
    if (refuge && refuge.S < S) { const saved = ((S - refuge.S) / S) * k; die *= 1 - COEF.migrateSave * saved; fx.out = COEF.migrateFlow * S * k; fx.to = refuge.id; }
    die += COEF.migrateCost * (S + COEF.wayIdle) * (1 - 0.4 * t.move); // 旅のコスト（よく動ける体ほど軽い）
  }
  fx.die += die;
  return fx;
}

// ---- 星の危機（ルール版9）：その回に町ができてから、1 tick あたりの小さな確率で（時間・汚れ・明るさのうねり・地熱で変わる）----
//   種類は星の状態から。予兆（omen）→ 山場（peak）。生きている町の効く発明と知識・プレイヤーの知恵と探求で守りがたまり、1 になれば防げる。
//   前と同じ方法（はたらき）は効きにくい（星がおぼえている s.memory）。山場の終わりまでに防げなければ、星がくだける（world.js の collapse）
export const CRISIS = {
  sun: ['cool', 'shelter', 'sense', 'water'], // 太陽がまぶしくなる
  asteroid: ['sense', 'defend', 'fly', 'compute'], // 大きな小惑星
  core: ['warmth', 'store', 'shelter', 'dive'], // 星の芯が冷えて空気がにげる
  hot: ['cool', 'clean', 'water', 'grow'], // 暑くなりすぎ
  ice: ['warmth', 'food', 'store', 'light'], // 凍りつく
};
function crisisKind(p, r) {
  const up = Math.max(0, p.luminosity / (p.lum0 || p.luminosity) - 1) / COEF.starSwing;
  const w = {
    sun: 0.6 + 3 * up, asteroid: 1, core: 0.4 + (3 * Math.max(0, 0.35 - p.internalHeat)) / 0.2 + (1 - (p.magnetic ?? 0.5)),
    hot: 0.4 + 2 * p.pollution + Math.max(0, p.temperature - 25) / 15 + p.co2 + COEF.smokeCrisis * (p.smoke || 0), // ルール版18：けむりの星は暑すぎの危機へ ice: 0.4 + Math.max(0, 10 - p.temperature) / 15 + Math.max(0, 0.3 - p.co2) * 3,
  };
  let x = r.next() * Object.values(w).reduce((a, b) => a + b, 0);
  for (const [k, v] of Object.entries(w)) { x -= v; if (x <= 0) return k; }
  return 'asteroid';
}
export const crisisProgress = (c, t) => clamp(c.stage === 'omen' ? (t - c.start) / Math.max(1, c.peakAt - c.start) : (t - c.peakAt) / Math.max(1, c.end - c.peakAt), 0, 1);
// 危機の1歩。marks＝{ wisdom, explore }（しるしの今の効き目）。かえす物：'collapse'（防げなかった）か null
export function crisisStep(s, p, k, per, marks) {
  if (!formed(p) || p.shatter) return null;
  let c = s.crisis;
  if (!c) {
    if (p.crisisHeat) p.crisisHeat = Math.abs(p.crisisHeat) < 0.05 ? 0 : r3(p.crisisHeat * (1 - per(0.002))); // 防いだあとは、ゆっくりもとにもどる
    if (p.sunBoost) p.sunBoost = p.sunBoost < 0.001 ? 0 : r6(p.sunBoost * (1 - per(0.002)));
    if (s.cycleCiv == null) return null; // その回に町ができるまでは来ない
    if (!s.civs.some((o) => o.state === 'alive')) return null; // ルール版10：生きている町がない時は来ない（知恵・探求で防げないまま くだけていた）
    if (s.crisisCalm != null) { if (s.tick < s.crisisCalm) return null; delete s.crisisCalm; } // 前のセーブを移しかえてしばらくは来ない
    const since = s.tick - Math.max(s.cycleCiv, s.crisisLast ?? -Infinity), lum = Math.abs(p.luminosity / (p.lum0 || p.luminosity) - 1 - (p.sunBoost || 0)) / COEF.starSwing;
    const h = COEF.crisisRate * clamp(since / COEF.crisisRamp, 0.2, 3) * (1 + 1.5 * p.pollution) * (1 + 0.5 * lum) * (1 + 2 * Math.max(0, 0.3 - p.internalHeat));
    const r = makeRng('crisis', s.seed, s.cycle || 0, s.tick);
    if (!r.chance(per(h))) return null;
    const kind = crisisKind(p, r), omen = Math.round(r.range(COEF.omenMin, COEF.omenMax)), peak = Math.round(r.range(COEF.peakMin, COEF.peakMax));
    c = s.crisis = { kind, stage: 'omen', start: s.tick, peakAt: s.tick + omen, end: s.tick + omen + peak, defense: 0 };
    addEvent(s, 'crisis', 'p0', { kind, stage: 'omen' }, true);
  }
  // ルール版10：危機の途中で町がぜんぶ ほろびたら、町がまた できるまで 危機は止まって待つ（予兆と山場の時計を進めない・星の芯の危機の空気もへらない）
  const wait = !s.civs.some((o) => o.state === 'alive');
  if (wait) { c.start += k; c.peakAt += k; c.end += k; }
  if (c.stage === 'omen' && s.tick >= c.peakAt) { c.stage = 'peak'; addEvent(s, 'crisis', 'p0', { kind: c.kind, stage: 'peak' }, true); }
  // 星の様子が変わる（予兆は小さく・山場で強く）
  const prog = crisisProgress(c, s.tick), sev = c.stage === 'omen' ? 0.15 * prog : 0.15 + 0.85 * prog;
  p.sunBoost = c.kind === 'sun' ? r6(0.14 * sev) : p.sunBoost || 0;
  p.crisisHeat = c.kind === 'hot' ? r3(45 * sev) : c.kind === 'ice' ? r3(-45 * sev) : c.kind === 'core' ? r3(-12 * sev) : p.crisisHeat || 0;
  if (c.kind === 'core' && c.stage === 'peak' && !wait) { const f = per(0.0008 * sev); p.nitrogen = r6(p.nitrogen * (1 - f)); p.water = r6(p.water * (1 - f)); p.magnetic = r3(Math.max(0.02, (p.magnetic ?? 0.5) * (1 - per(0.0003)))); }
  // 守り
  const fns = CRISIS[c.kind], mem = (s.memory || {})[c.kind] || {};
  let score = 0;
  for (const civ of s.civs) {
    if (civ.state !== 'alive') continue;
    let v = 0;
    for (const x of civ.techs || []) if (fns.includes(x.fn)) v += Math.min(6, x.lv || 1) / 3 / (1 + COEF.crisisMemory * (mem[x.fn] || 0));
    score += Math.min(4, v) * (0.6 + 0.4 * clamp(Math.log10((civ.knowledge || 0) + 1) / 3, 0, 1.5));
  }
  c.defense = r6(Math.min(1, c.defense + COEF.defendRate * score * k * (1 + COEF.wisdomDefend * (marks.wisdom || 0) + COEF.exploreDefend * (marks.explore || 0))));
  if (c.defense >= 1) { // 防げた：使ったはたらきを星がおぼえる（次の同じ危機には効きにくい）
    const m = (s.memory || (s.memory = {}))[c.kind] || (s.memory[c.kind] = {});
    for (const f of fns) if (s.civs.some((o) => o.state === 'alive' && (o.techs || []).some((x) => x.fn === f))) m[f] = (m[f] || 0) + 1;
    addEvent(s, 'avert', 'p0', { kind: c.kind, stage: c.stage }, true);
    s.crisis = null; s.crisisLast = s.tick; s.averted = (s.averted || 0) + 1;
    return null;
  }
  return s.tick >= c.end ? 'collapse' : null;
}
// 窓とシェアに渡す形：{ kind, stage, progress, signs（空の色・地震・海がへる・太陽が大きい・空気がうすい・寒さ・暑さ・空の星）, defense }
export function crisisView(c, t) {
  if (!c) return null;
  const prog = crisisProgress(c, t), v = c.stage === 'omen' ? 0.15 + 0.45 * prog : 0.6 + 0.4 * prog, pk = c.stage === 'peak' ? 1 : 0;
  const S = { sun: { sun: v, heat: v * 0.8, sky: v * 0.6 }, asteroid: { rock: v, sky: v * 0.3, quake: v * 0.5 * pk }, core: { quake: v, air: v * 0.8, sea: v * 0.5 }, hot: { heat: v, sky: v * 0.7, sea: v * 0.6 }, ice: { cold: v, sky: v * 0.5, sea: v * 0.4 } }[c.kind] || {};
  const signs = { sky: 0, quake: 0, sea: 0, sun: 0, air: 0, cold: 0, heat: 0, rock: 0 };
  for (const [k, x] of Object.entries(S)) signs[k] = r3(x);
  return { kind: c.kind, stage: c.stage, progress: r3(prog), signs, defense: r3(c.defense) };
}

// 崩壊の時に生きのびる系統：深い海・土にもぐる（ねむる）・小さい・胞子（光合成で小さい）・空気を使わない命は生きのびやすい（運も）。
//   それに加えて、コロニーの保管庫：コロニーのまわりの地域（region とそのとなり）にいた系統から。かえす物：[{ id, how: 'deep'|'hide'|'vault' }]
export function arkOf(s, region) {
  const alive = s.lineages.filter((L) => !L.extinct), r = makeRng('ark', s.seed, s.cycle || 0), out = [];
  const sc = alive.map((L) => {
    const t = traits(L.genome), tot = Object.values(L.pops).reduce((a, b) => a + b, 0), deep = (L.pops.r7 || 0) / Math.max(1, tot), chemo = L.genome.respiration === 'chemo';
    const q = clamp(0.03 + 0.55 * deep + (t.winter === 'sleep' ? 0.25 : 0) + (t.size < 0.35 ? 0.2 * (1 - t.size) : 0) + (t.photo > 0.4 && t.size < 0.4 ? 0.15 : 0) + (chemo ? 0.15 : 0), 0, 0.9);
    return { L, q, roll: r.next(), deep: deep > 0.3 || chemo };
  });
  for (const x of sc.filter((y) => y.roll < y.q).sort((a, b) => b.q - a.q || (a.L.id < b.L.id ? -1 : 1)).slice(0, COEF.arkMax)) out.push({ id: x.L.id, how: x.deep ? 'deep' : 'hide' });
  const near = NEIGHBORS[region] || [], w = (L) => (L.pops[region] || 0) + 0.3 * near.reduce((a, n) => a + (L.pops[n] || 0), 0);
  for (const L of alive.filter((L) => !out.some((o) => o.id === L.id) && w(L) > 1).sort((a, b) => w(b) - w(a) || (a.id < b.id ? -1 : 1)).slice(0, COEF.vaultMax)) out.push({ id: L.id, how: 'vault' });
  return out;
}
