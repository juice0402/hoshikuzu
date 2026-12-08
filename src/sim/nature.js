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
