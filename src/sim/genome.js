// 系統のゲノム（03 の 2・5）：見た目の DNA（src/art/creature.js）＋ 見えない遺伝子（耐性・呼吸・食性・知能の素）
// 器官の発達度は見た目と働きの両方に使う＝退化も発達も絵に出る
import { makeRng, clamp } from '../core/rng.js';
import { randomDNA, mutate as mutateDNA } from '../art/creature.js';

const r2 = (v) => Math.round(v * 100) / 100;

// 生命の発生：海にすむ小さなもの（軟体・浮遊）から
export function firstGenome(seed, env) {
  const r = makeRng('genome-first', seed);
  let dna = randomDNA(`life-${seed}`);
  for (let i = 0; i < 20 && !['blob', 'floater'].includes(dna.bodyPlan); i++) dna = randomDNA(`life-${seed}-${i}`);
  dna = { ...dna, armDev: r2(dna.armDev * 0.4), legDev: 0, finDev: r2(0.4 + r.next() * 0.4) };
  return {
    dna,
    tempCenter: Math.round(env.temperature + r.range(-6, 6)),
    tempWidth: Math.round(r.range(18, 30)),
    respiration: env.o2ratio > 0.12 ? 'oxygen' : 'chemo',
    diet: r.chance(0.6) ? 'plant' : 'omni',
    birthRate: r2(r.range(0.08, 0.16)),
    brainPotential: r2(r.range(0, 0.25)),
    cooperation: r2(r.range(0, 0.4)),
    symbiosis: r2(r.range(0, 0.4)),
    mutationRate: r2(r.range(0.04, 0.09)),
  };
}

// 親から子へ：多くはそのまま、少しだけ変える（変異は向きを決めずランダム。選ぶのは生き残り）
export function mutateGenome(g, key, boost = 1) {
  const r = makeRng('genome-mutate', g.dna.seed, key);
  const c = { ...g, dna: mutateDNA(g.dna, key, boost) };
  const genes = ['tempCenter', 'tempWidth', 'birthRate', 'brainPotential', 'cooperation', 'symbiosis', 'mutationRate', 'respiration', 'diet', 'finDev'];
  const n = r.int(1, 2);
  for (let i = 0; i < n; i++) {
    const k = r.pick(genes);
    if (k === 'tempCenter') c.tempCenter = Math.round(c.tempCenter + r.range(-9, 9) * boost);
    else if (k === 'tempWidth') c.tempWidth = Math.round(clamp(c.tempWidth + r.range(-4, 4), 8, 60));
    else if (k === 'birthRate') c.birthRate = r2(clamp(c.birthRate + r.range(-0.03, 0.03), 0.02, 0.3));
    else if (k === 'mutationRate') c.mutationRate = r2(clamp(c.mutationRate + r.range(-0.02, 0.02), 0.01, 0.3));
    else if (k === 'respiration') { if (r.chance(0.35)) c.respiration = c.respiration === 'oxygen' ? 'chemo' : 'oxygen'; }
    else if (k === 'diet') { if (r.chance(0.2)) c.diet = c.diet === 'plant' ? 'omni' : 'plant'; }
    else if (k === 'finDev') c.dna = { ...c.dna, finDev: r2(clamp((c.dna.finDev ?? 0) + r.range(-0.25, 0.25), 0, 1)) };
    else c[k] = r2(clamp(c[k] + r.range(-0.1, 0.16), 0, 1)); // 脳・協調・共生はゆっくり育ちやすい（選ぶのは生き残り）
  }
  // 知恵と協力は毎世代すこしずつゆらぐ（少し上向き。残るかは環境しだい）
  c.brainPotential = r2(clamp(c.brainPotential + r.range(-0.04, 0.06), 0, 1));
  c.cooperation = r2(clamp(c.cooperation + r.range(-0.04, 0.05), 0, 1));
  // 体型がかわる大きな変異（まれ）：海の軟体から脚のある体・浮く体へ、またその逆へ
  if (r.chance(0.06 * boost)) {
    const to = { blob: ['quad', 'floater'], floater: ['blob', 'biped'], quad: ['biped', 'blob'], biped: ['quad', 'floater'] }[c.dna.bodyPlan] || ['quad', 'blob'];
    const plan = r.pick(to);
    c.dna = { ...c.dna, bodyPlan: plan, legDev: ['quad', 'biped'].includes(plan) ? r2(Math.max(0.3, c.dna.legDev ?? 0)) : 0 };
  }
  if (c.dna.bodyPlan === 'blob' || c.dna.bodyPlan === 'floater') c.dna = { ...c.dna, legDev: 0 };
  return c;
}

// 派生値（D）：毎回ここから計算し、保存しない
export function traits(g) {
  const d = g.dna;
  const fin = d.finDev ?? 0;
  const aquatic = clamp(Math.max(fin, d.bodyPlan === 'blob' ? 0.35 : 0, (d.tentacleDev ?? 0) * 0.3), 0, 1);
  const buoyancy = clamp(d.bodyPlan === 'floater' ? 0.85 : (d.wingDev ?? 0) * 0.7, 0, 1);
  const legs = ['blob', 'floater'].includes(d.bodyPlan) ? 0 : d.legDev ?? 0;
  const mobility = clamp(Math.max(legs, buoyancy * 0.8, fin * 0.6), 0, 1);
  const arms = (d.armDev ?? 0) * clamp((d.armCount ?? 2) / 2, 0.5, 1.3);
  const manipulation = clamp(Math.max(arms, (d.tentacleDev ?? 0) * 0.8, g.symbiosis * 0.6), 0, 1);
  const organs = ['armDev', 'legDev', 'eyeDev', 'wingDev', 'tailDev', 'tentacleDev', 'finDev', 'hornDev'].reduce((s, k) => s + (d[k] ?? 0), 0);
  const size = ((d.bodyW ?? 0.5) + (d.bodyH ?? 0.5)) / 2;
  const sapience = clamp(g.brainPotential * 0.5 + g.cooperation * 0.25 + manipulation * 0.25, 0, 1);
  return { aquatic, buoyancy, legs, mobility, manipulation, organCost: organs, size, sapience };
}
