// 自然のできごと（ルール版7・長い時間の検証から）：できあがった星でも、めったに彗星・小惑星・大きな噴火が起きる。
// 星（太陽）の明るさがとてもゆっくりうねる（氷の時代と暑い時代）。どれも「起こすできごと」ではなく、1 tick あたりの確率と量の法則
//   ＝通常と放置で同じ（per で k tick ぶんの確率）。数百〜数千時間たっても、星が1つのつりあいで止まらず、絶滅と再発展がくり返される
import { COEF } from './params.js';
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
  p.luminosity = r6(p.lum0 * starSwing(s, p, s.tick));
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

// ---- 季節（ルール版8）：しくみの季節は「1年の中の動き」ではなく、地域ごとの「季節の強さ」と、それに合わせた生き方の進化 ----
//   季節の強さ：軸の傾き（度）と緯度（極・温帯・赤道）と場所（陸・岸・浅い海・深い海）から。傾きのない星でも少し
//   冬のきびしさ W＝季節の強さ×その地域の寒さ（1 tick＝1万年なので、冬の効きは毎 tick の平均として出生と死に入る）
//   冬のすごし方（genome.js の traits.winter）：stay そのまま・sleep ねむる・migrate 渡る。決めるのは法則だけ（どの系統がどうなるかは決めない）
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
  const c = -Math.tan(L * Math.PI * 0.49) * Math.tan(dec);
  const day = c <= -1 ? 1 : c >= 1 ? 0 : Math.acos(c) / Math.PI;
  const tiltT = clamp(tilt / COEF.seasonTilt, 0, 1.5) * (0.12 + 0.88 * L ** 1.3) * s;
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
// 星ぜんたいの季節の強さ（地域の面積でならす）
export function planetSeason(p, area) {
  let a = 0, w = 0;
  for (const g of p.regions) { const x = area?.[g.id] ?? 0; a += seasonAmp(p, g) * x; w += x; }
  return r3(w > 0 ? a / w : 0);
}
// 冬の寒さ（0〜1）と、冬のいちばん寒い気温のめやす
export const coldOf = (g) => clamp((COEF.winterWarm - g.temperature) / COEF.winterSpan, 0, 1);
export const winterTemp = (g, amp) => g.temperature - amp * COEF.winterDrop;
// 地域ごとの季節の強さ amp と冬のきびしさ W（1歩のはじめに1回）
export function seasonMap(p) {
  const amp = {}, W = {};
  for (const g of p.regions) { amp[g.id] = seasonAmp(p, g); W[g.id] = r3(amp[g.id] * coldOf(g)); }
  return { amp, W };
}

// 系統×地域の冬の効き方（1 tick あたり）
//   die：死ぬ割合に足す・birth：出生にかける・out：となりへ流れる割合・to：流れる先
//   refuge：となりのうち、住めて冬のいちばんおだやかな地域 { id, W }（なければ null）
export function winterFx(g, t, reg, amp, W, refuge) {
  const fx = { die: 0, birth: 1, out: 0, to: null };
  const way = t.winter;
  if (way === 'sleep') fx.birth = 1 - COEF.sleepBirth * (W + COEF.wayIdle) * (0.4 + 0.6 * t.hibernate); // 動ける季節が短い（冬がなくても少し重い）
  if (W <= 0) { if (way === 'migrate') fx.die = COEF.migrateCost * COEF.wayIdle; return fx; }
  // そのまま冬をこす：寒さに強くないほど減る（大きな体は少しまし）・草を食べる命は冬の食べ物不足でさらに少し
  const weak = clamp((g.tempCenter - 0.5 * g.tempWidth * (0.85 + 0.3 * t.size) - winterTemp(reg, amp)) / 20, 0, 1);
  let die = COEF.winterDeath * W * (0.35 + 0.65 * weak) + COEF.winterFood * W * (1 - t.meat) * (1 - 0.5 * t.photo);
  if (way === 'sleep') die *= 1 - COEF.sleepSave * (0.4 + 0.6 * t.hibernate);
  else if (way === 'migrate') {
    const k = (0.4 + 0.6 * t.roam) * t.move;
    if (refuge && refuge.W < W) { const saved = ((W - refuge.W) / W) * k; die *= 1 - COEF.migrateSave * saved; fx.out = COEF.migrateFlow * W * k; fx.to = refuge.id; }
    die += COEF.migrateCost * (W + COEF.wayIdle) * (1 - 0.4 * t.move); // 旅のコスト（よく動ける体ほど軽い）
  }
  fx.die = die;
  return fx;
}
