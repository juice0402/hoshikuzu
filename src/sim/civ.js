// 文明（03 の 7）：知性・人口・操作の手段がそろうと町ができる。手がなくても共生や触手で建てられる。
// 浮く建物は「低い重力＋浮遊鉱石＋浮く体か技術」のときだけ。滅びた町は遺跡になり、知識の痕跡を次へ残す
import { clamp } from '../core/rng.js';
import { COEF } from './params.js';
import { addEvent } from './events.js';

export function updateCivs(s, d, ctx, k = 1) { // k：まとめて進めた tick の数（world.js の step）
  const p = s.planet;
  // 1. 文明の芽：条件を一定の期間みたした系統だけ
  for (const L of ctx.alive) {
    const t = ctx.traits.get(L.id), pop = ctx.total.get(L.id);
    const has = s.civs.some((c) => c.lineageId === L.id && (c.state === 'alive' || s.tick - (c.ended ?? -1e9) < COEF.civRest)); // ほろびた系統は、しばらく町を作らない
    const ready = !has && t.manipulation >= 0.25 && t.sapience >= COEF.civSapience && pop >= COEF.civPopulation;
    s.civProgress[L.id] = ready ? (s.civProgress[L.id] || 0) + k : 0;
    if (s.civProgress[L.id] >= COEF.civTicks) {
      s.civProgress[L.id] = 0;
      foundCiv(s, L, t, d);
    }
  }
  // 2. 生きている文明の歩み
  for (const c of s.civs) {
    if (c.state === 'ruin') { c.ruin = Math.round(clamp(c.ruin + 0.002 * k, 0, 1) * 1000) / 1000; continue; }
    const L = s.lineages.find((l) => l.id === c.lineageId);
    const pop = L && !L.extinct ? ctx.total.get(L.id) || 0 : 0;
    c.low = pop < 40 ? (c.low || 0) + k : 0; // 数が少ない日がつづいたら、ほろびる（すぐにはほろびない）
    if (c.low >= COEF.civFade || !L || L.extinct) {
      c.state = 'ruin'; c.ended = s.tick;
      addEvent(s, 'ruin', c.id, { lineage: c.lineageId, tech: c.techLevel }, true);
      continue;
    }
    const g = L.genome, t = ctx.traits.get(L.id);
    c.knowledge += (pop / 1000) * (0.4 + g.brainPotential) * 0.06 * (1 + g.cooperation) * k;
    const lv = Math.min(6, Math.floor(Math.log2(1 + c.knowledge / 3)));
    if (lv > c.techLevel) { c.techLevel = lv; addEvent(s, 'tech', c.id, { level: lv }, lv >= 3); }
    c.buildings = clamp(Math.floor(pop / 120), 1, 16);
    const fly = d.gravity < 0.8 && p.floatMineral > 0.3 && (t.buoyancy > 0.4 || c.techLevel >= 3);
    if (fly && !c.floatTech) addEvent(s, 'float', c.id, {}, true);
    c.floatTech = fly;
    p.pollution += COEF.pollutionRate * c.techLevel * (pop / 1000) * (c.techLevel >= 4 ? 0.4 : 1) * k;
    if (c.techLevel >= 4) p.pollution *= k === 1 ? 0.995 : 0.995 ** k; // 修復の技術
  }
}

// 遺跡が多すぎるときは、古い物から「受けつがれる知識」にまとめる（記録の上限・世界の可能性はせばめない）
export function compactRuins(s) {
  const ruins = s.civs.filter((c) => c.state === 'ruin');
  if (ruins.length <= COEF.maxRuins) return;
  const drop = new Set(ruins.slice(0, ruins.length - COEF.maxRuins).map((c) => c.id));
  for (const c of s.civs) if (drop.has(c.id)) s.legacy = (s.legacy || 0) + c.knowledge * 0.2 * (1 - c.ruin);
  s.civs = s.civs.filter((c) => !drop.has(c.id));
}

function foundCiv(s, L, t, d) {
  const p = s.planet;
  const n = s.nextCiv++;
  const hands = (L.genome.dna.armDev ?? 0) >= 0.25;
  let material = 'stone';
  if (t.aquatic > 0.6) material = 'shell';
  else if (!hands && L.genome.symbiosis >= 0.4) material = 'fungus'; // 手のかわりに共生で育てる建物
  else if (p.floatMineral > 0.4) material = 'crystal';
  else if (p.regions.reduce((a, r) => a + r.plantBiomass, 0) / p.regions.length > 0.55) material = 'fungus';
  const legacy = (s.legacy || 0) * 0.5 + s.civs.filter((c) => c.state === 'ruin').reduce((a, c) => a + c.knowledge * 0.2 * (1 - c.ruin), 0);
  const c = {
    id: `C${n}`, lineageId: L.id, born: s.tick, ended: null, cultureSeed: `${s.seed}-C${n}`,
    material, hands, means: hands ? 'arms' : (L.genome.dna.tentacleDev ?? 0) * 0.8 >= 0.25 ? 'tentacle' : 'symbiosis',
    // くらす所は、その生き物の体から（水にすむ・浮く・脚がない → 水べ・空・穴）。建物の土台と形の表に使う
    habitat: t.aquatic > 0.6 ? 'water' : t.buoyancy > 0.5 ? 'sky' : (t.legs ?? 1) < 0.2 ? 'burrow' : 'land',
    floatTech: false, knowledge: legacy, techLevel: 0, buildings: 1, state: 'alive', ruin: 0,
  };
  s.civs.push(c);
  addEvent(s, 'civ', c.id, { lineage: L.id, material, means: c.means }, true);
  void d;
}
