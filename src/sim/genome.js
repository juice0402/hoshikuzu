// 系統のゲノム（03 の 2・5）：見た目の DNA（src/art/creature.js）＋ 見えない遺伝子（耐性・呼吸・食べ方・毒・光合成・共生・すみか作り・知能の素）
// 器官の発達度は見た目と働きの両方に使う＝退化も発達も絵に出る。ルール版4：目・角・しっぽ・色・模様にも働き（traits）
// 変異は向きを決めずランダム（ときどき大きく跳ぶ）。どれが残るかは、生き物どうしの関係と環境（ecology.js・world.js）が決める
import { makeRng, clamp } from '../core/rng.js';
import { randomDNA, mutate as mutateDNA } from '../art/creature.js';
import { partsFromDna, syncDevs, partTraits, mutateParts, mixParts } from './body.js';
import { COEF } from './params.js';

const r2 = (v) => Math.round(v * 100) / 100;
// ルール版8：冬にねむる・休む傾き winter／渡る傾き roam／群れる傾き herd（どれも 0〜1）
const WAYS = ['winter', 'roam', 'herd'];
// ルール版4で足した遺伝子と、前のセーブのゲノムでのふだんの値
// meat：食べ方（0 植物だけ … 1 ほかの命をかる）・toxin：毒・photo：光合成・parasite：共生の向き（0 たすけあう … 1 すみつく）・builder：すみか作り
export function withGenes(g0) {
  let g = g0;
  if (g.meat == null) g = { ...g, meat: g.diet === 'omni' ? 0.4 : 0.1, toxin: 0, photo: 0, parasite: 0.2, builder: 0 };
  if (g.decomp == null) g = { ...g, decomp: 0 }; // ルール版6：分解（枯れた物を食べる）
  if (g.dna && !g.dna.parts) g = { ...g, dna: withParts(g.dna) }; // ルール版6：体の部位（前の器官の値から、同じ見た目になるように）
  if (g.winter == null) { const r = makeRng('genome-genes8', g.dna?.seed ?? ''); g = { ...g, winter: r2(r.range(0, 0.25)), roam: r2(r.range(0, 0.25)), herd: r2(r.range(0, 0.3)) }; } // ルール版8：系統ごとに決まった低めの値
  return g;
}
export const withParts = (d) => (d.parts ? d : syncDevs({ ...d, parts: partsFromDna(d) }));

// 生命の発生：海にすむ小さなもの（軟体・浮遊）から
export function firstGenome(seed, env) {
  const r = makeRng('genome-first', seed);
  let dna = randomDNA(`life-${seed}`);
  for (let i = 0; i < 20 && !['blob', 'floater'].includes(dna.bodyPlan); i++) dna = randomDNA(`life-${seed}-${i}`);
  dna = { ...dna, armDev: r2(dna.armDev * 0.4), legDev: 0, finDev: r2(0.4 + r.next() * 0.4) };
  dna = withParts(dna); // ルール版6：体は部位のリストで遺伝する
  const meat = r2(r.range(0, 0.4));
  return {
    dna,
    tempCenter: Math.round(env.temperature + r.range(-6, 6)),
    tempWidth: Math.round(r.range(18, 30)),
    respiration: env.o2ratio > 0.12 ? 'oxygen' : 'chemo',
    diet: meat > 0.3 ? 'omni' : 'plant',
    birthRate: r2(r.range(0.08, 0.16)),
    brainPotential: r2(r.range(0, 0.25)),
    cooperation: r2(r.range(0, 0.4)),
    symbiosis: r2(r.range(0, 0.4)),
    mutationRate: r2(r.range(0.04, 0.09)),
    meat, toxin: r2(r.range(0, 0.15)), photo: r2(r.range(0, 0.35)), parasite: r2(r.range(0, 0.6)), builder: r2(r.range(0, 0.2)),
    decomp: r2(makeRng('genome-first6', seed).range(0, 0.3)), // ルール版6（前の値の並びは変えない）
    ...first8(seed),
  };
}
// ルール版8：はじめの命の冬のすごし方・渡り・群れ（低め・前の値の並びは変えない）
function first8(seed) { const r = makeRng('genome-first8', seed); return { winter: r2(r.range(0, 0.2)), roam: r2(r.range(0, 0.2)), herd: r2(r.range(0, 0.25)) }; }

const GENES = ['tempCenter', 'tempWidth', 'birthRate', 'brainPotential', 'cooperation', 'symbiosis', 'mutationRate', 'respiration', 'meat', 'finDev', 'toxin', 'photo', 'parasite', 'builder', 'decomp'];
const UNIT = ['brainPotential', 'cooperation', 'symbiosis', 'meat', 'toxin', 'photo', 'parasite', 'builder', 'decomp'];

// 親から子へ：多くはそのまま、少しだけ変える（変異は向きを決めずランダム。選ぶのは生き残り）
export function mutateGenome(g0, key, boost = 1) {
  const g = withGenes(g0), r = makeRng('genome-mutate', g.dna.seed, key);
  const c = { ...g, dna: { ...mutateDNA(g.dna, key, boost), parts: mutateParts(g.dna.parts, `${g.dna.seed}.${key}`, boost) } }; // 器官は部位の変異で（mutateDNA の器官の値は下で部位から写しなおす）
  const n = r.int(1, 3);
  for (let i = 0; i < n; i++) {
    const k = r.pick(GENES);
    if (k === 'tempCenter') c.tempCenter = Math.round(c.tempCenter + r.range(-9, 9) * boost);
    else if (k === 'tempWidth') c.tempWidth = Math.round(clamp(c.tempWidth + r.range(-4, 4), 8, 60));
    else if (k === 'birthRate') c.birthRate = r2(clamp(c.birthRate + r.range(-0.03, 0.03), 0.02, 0.3));
    else if (k === 'mutationRate') c.mutationRate = r2(clamp(c.mutationRate + r.range(-0.02, 0.02), 0.01, 0.3));
    else if (k === 'respiration') { if (r.chance(0.35)) c.respiration = c.respiration === 'oxygen' ? 'chemo' : 'oxygen'; }
    else if (k === 'finDev') { const f = c.dna.parts.find((x) => x.t === 'fin'); if (f) f.s = r2(clamp(f.s + r.range(-0.25, 0.25), 0, 1)); else if (r.chance(0.3)) c.dna.parts.push({ t: 'fin', n: 1, s: 0.25, at: 'mid', sym: 1 }); } // 泳ぐ向き・陸の向き
    else if (['brainPotential', 'cooperation', 'symbiosis'].includes(k)) c[k] = r2(clamp(c[k] + r.range(-0.1, 0.16), 0, 1)); // 脳・協調・共生はゆっくり育ちやすい（選ぶのは生き残り）
    else c[k] = r2(clamp(c[k] + r.range(-0.2, 0.2), 0, 1)); // 食べ方・毒・光合成・共生の向き・すみか作り
  }
  // まれに大きく跳ぶ（どの向きにも）：予想できない枝分かれのたね
  if (r.chance(0.05 * boost)) { const k = r.pick(UNIT); c[k] = r2(r.next()); }
  // 知恵と協力は毎世代すこしずつゆらぐ（少し上向き。残るかは環境しだい）
  c.brainPotential = r2(clamp(c.brainPotential + r.range(-0.04, 0.06), 0, 1));
  c.cooperation = r2(clamp(c.cooperation + r.range(-0.04, 0.05), 0, 1));
  // 体型がかわる大きな変異（まれ）：海の軟体から脚のある体・浮く体へ、またその逆へ
  if (r.chance(0.06 * boost)) {
    const to = { blob: ['quad', 'floater', 'plantoid'], floater: ['blob', 'biped'], quad: ['biped', 'blob'], biped: ['quad', 'floater'], plantoid: ['blob', 'crystal'], crystal: ['plantoid', 'quad'] }[c.dna.bodyPlan] || ['quad', 'blob'];
    const plan = r.pick(to);
    c.dna = { ...c.dna, bodyPlan: plan };
    if (['quad', 'biped'].includes(plan) && !c.dna.parts.some((x) => x.t === 'leg')) c.dna.parts.push({ t: 'leg', n: plan === 'quad' ? 2 : 1, s: 0.3, at: 'under', sym: 1 }); // 歩く体になると脚が生える
  }
  c.dna = syncDevs(c.dna);
  c.diet = c.meat > 0.3 ? 'omni' : 'plant'; // 前の形の目印（表示用）
  // ルール版8：冬のすごし方・渡り・群れも小さく変わり、まれに跳ぶ（ほかの乱数の並びを変えないよう、別の系列で）
  const r8 = makeRng('genome-mutate8', g.dna.seed, key);
  for (const k of WAYS) if (r8.chance(0.3)) c[k] = r2(clamp((c[k] ?? 0) + r8.range(-0.16, 0.16), 0, 1));
  if (r8.chance(0.04 * boost)) c[r8.pick(WAYS)] = r2(r8.next());
  return c;
}

// ルール版6：部位から働きを数える（前の器官の値の式と同じ向き。殻は守るが重く遅い・翼は体と殻が重いほど飛びにくい・部位が多いほどエネルギーがいる）
function partBased(g, d) {
  const size = ((d.bodyW ?? 0.5) + (d.bodyH ?? 0.5)) / 2, b = partTraits(d, size);
  const mobility = clamp(Math.max(b.legs, b.buoyancy * 0.8, b.fin * 0.6), 0, 1);
  const manipulation = clamp(Math.max(b.grip, g.symbiosis * 0.6), 0, 1);
  const sapience = clamp(g.brainPotential * 0.5 + g.cooperation * 0.25 + manipulation * 0.25, 0, 1);
  const defense = clamp(b.defense + size * 0.25 + (d.bodyPlan === 'crystal' ? 0.35 : 0) + g.builder * 0.2, 0, 1);
  const speed = clamp(mobility * 0.75 + b.tail * 0.2 + b.buoyancy * 0.15 - b.shell * 0.25, 0, 1);
  const colorful = clamp(((d.sat ?? 50) - 30) / 45 * 0.7 + (d.pattern && d.pattern !== 'none' ? 0.3 : 0) + b.show, 0, 1);
  return {
    aquatic: b.aquatic, buoyancy: b.buoyancy, legs: b.legs, mobility, manipulation, organCost: b.upkeep, size, sapience, parts: b.count,
    detect: b.detect, defense, speed, colorful, camo: 1 - colorful, meat: g.meat, toxin: g.toxin, photo: g.photo, builder: g.builder, decomp: g.decomp ?? 0,
    ...ways(g, speed, b.buoyancy, b.fin),
  };
}

// ルール版8：冬のすごし方・群れ（窓の担当との約束：この名前と値）
//   winter：'stay' そのまま｜'sleep' ねむる・休む｜'migrate' 渡る（渡る傾きが上で、動ける体＝速さ・翼・ヒレがある時。体がなければねむる）
//   social：'solo' ひとり｜'pair' つがい｜'herd' 群れ｜'colony' 巣（群れが強く、すみか作りも強い）・group：窓に一度に出す数の目安 1〜8
//   しくみで使う数：hibernate ねむる傾き・roam 渡る傾き・herd 群れる傾き・move 動ける体
function ways(g, speed, buoyancy, fin) {
  const wv = g.winter ?? 0, rv = g.roam ?? 0, hv = g.herd ?? 0, move = clamp(Math.max(speed, buoyancy * 0.9, fin * 0.8), 0, 1);
  const winter = Math.max(wv, rv) < COEF.wayMin ? 'stay' : rv >= wv && move >= COEF.wayMove ? 'migrate' : 'sleep';
  const social = hv < 0.3 ? 'solo' : hv < 0.5 ? 'pair' : hv >= 0.6 && (g.builder ?? 0) >= 0.45 ? 'colony' : 'herd';
  const group = social === 'solo' ? 1 : social === 'pair' ? 2 : social === 'colony' ? clamp(Math.round(3 + (hv - 0.6) * 7.5), 3, 6) : clamp(Math.round(3 + (hv - 0.5) * 10), 3, 8);
  return { winter, social, group, hibernate: wv, roam: rv, herd: hv, move };
}

// ---- まざる子（ルール版5）：ポケフュージョンの考え方。形はどちらも自分たちの部品 ----
const ORG = ['armDev', 'legDev', 'eyeDev', 'wingDev', 'tailDev', 'tentacleDev', 'finDev', 'hornDev'];
const LEGLESS = ['blob', 'floater', 'plantoid', 'crystal'];
const hueMix = (a, b, t) => Math.round(((((a ?? 0) + (((((b ?? 0) - (a ?? 0)) % 360) + 540) % 360 - 180) * t) % 360) + 360) % 360);
const fixLegs = (d) => {
  if (d.parts) { const parts = !LEGLESS.includes(d.bodyPlan) && !d.parts.some((x) => x.t === 'leg') ? [...d.parts, { t: 'leg', n: d.bodyPlan === 'quad' ? 2 : 1, s: 0.3, at: 'under', sym: 1 }] : d.parts; return syncDevs({ ...d, parts }); }
  return LEGLESS.includes(d.bodyPlan) ? { ...d, legDev: 0 } : (d.legDev ?? 0) < 0.15 ? { ...d, legDev: 0.3 } : d;
};
// 共生（たすけあう）の相手とまざる：体の部品は半分ずつどちらかから・色は2つの間・性質は得意な方をもらう（光合成の相手とまざると光合成する体に）
export function fuseGenome(g0, h0, key, boost = 1) {
  const g = withGenes(g0), h = withGenes(h0), r = makeRng('genome-fuse', g.dna.seed, h.dna.seed, key);
  const c = mutateGenome(g, key, boost), a = c.dna, b = h.dna;
  let dna = { ...a };
  for (const k of ORG) if (r.chance(0.5)) dna[k] = b[k] ?? 0;
  for (const k of ['bodyW', 'bodyH', 'headSize']) dna[k] = r2(((a[k] ?? 0.5) + (b[k] ?? 0.5)) / 2 + r.range(-0.08, 0.08));
  if (r.chance(0.35)) dna.bodyPlan = b.bodyPlan;
  if (r.chance(0.5)) dna.headShape = b.headShape ?? dna.headShape;
  if (r.chance(0.5)) dna.pattern = b.pattern;
  dna.eyeCount = r.chance(0.5) ? b.eyeCount ?? dna.eyeCount : dna.eyeCount;
  dna.hue = hueMix(a.hue, b.hue, r.range(0.3, 0.7)); dna.accentHue = b.hue ?? dna.accentHue; // 相手の色が模様に
  dna.sat = Math.round(clamp(((a.sat ?? 50) + (b.sat ?? 50)) / 2 + r.range(0, 8), 20, 85));
  if (a.parts && b.parts) dna.parts = mixParts(a.parts, b.parts, `${a.seed}|${b.seed}|${key}`); // ルール版6：部位も半分ずつ
  dna = fixLegs(dna);
  if (dna.parts) dna = syncDevs(dna);
  const best = (k, f = 0.85) => r2(Math.max(c[k] ?? 0, h[k] ?? 0) * r.range(f, 1));
  const out = {
    ...c, dna, photo: best('photo'), toxin: best('toxin', 0.7), builder: best('builder', 0.7),
    tempCenter: Math.round((c.tempCenter + h.tempCenter) / 2), tempWidth: Math.max(c.tempWidth, h.tempWidth),
    meat: r2((c.meat + h.meat) / 2), birthRate: r2((c.birthRate + h.birthRate) / 2), cooperation: r2(Math.max(c.cooperation, h.cooperation)),
    brainPotential: r2((c.brainPotential + h.brainPotential) / 2 + r.range(0, 0.1)), symbiosis: r2(c.symbiosis * 0.55), // 相手は体の中に入ったので、共生はよわく
    respiration: r.chance(0.5) ? h.respiration : c.respiration,
  };
  const r8 = makeRng('genome-fuse8', g.dna.seed, h.dna.seed, key); // ルール版8：冬のすごし方と渡りはどちらかから・群れは得意な方
  out.winter = r8.chance(0.5) ? h.winter : c.winter; out.roam = r8.chance(0.5) ? h.roam : c.roam; out.herd = r2(Math.max(c.herd, h.herd) * r8.range(0.85, 1));
  out.diet = out.meat > 0.3 ? 'omni' : 'plant';
  return out;
}
// すみつく命が相手の体をのっとる：形は相手（体型・器官・大きさ）・色と模様と性質は自分。すむ気温は相手の場所に合う
export function takeoverGenome(g0, h0, key, boost = 1) {
  const g = withGenes(g0), h = withGenes(h0), r = makeRng('genome-takeover', g.dna.seed, h.dna.seed, key);
  const c = mutateGenome(g, key, boost), a = c.dna, b = h.dna;
  const dna = fixLegs({ ...b, seed: a.seed, parentIds: a.parentIds, hue: a.hue, accentHue: a.accentHue, sat: Math.min(90, (a.sat ?? 50) + 10), light: a.light ?? b.light, pattern: a.pattern === 'none' ? r.pick(['spots', 'stripe']) : a.pattern, eyeCount: a.eyeCount ?? b.eyeCount });
  // ルール版8：冬のすごし方と群れは自分の性質・渡りは相手の体の動きとまざる
  return { ...c, dna, tempCenter: h.tempCenter, tempWidth: Math.round((c.tempWidth + h.tempWidth) / 2), parasite: r2(c.parasite * 0.5), symbiosis: r2(c.symbiosis * 0.6), birthRate: r2(Math.max(c.birthRate, h.birthRate * 0.9)), roam: r2((c.roam + h.roam) / 2) };
}

// 派生値（D）：毎回ここから計算し、保存しない。外見の多くに働きがある（ルール版4）
//   目 → 見つける力 detect／角・殻の体・すみか → 守り defense／しっぽ・翼・脚・ヒレ → 速さ speed
//   色のあざやかさと模様 → 目立つ colorful（毒があれば警告になり、なければ見つかりやすい）／くすんだ色 → 景色にとけこむ camo
// 12/9 最適化：ゲノムは作ったあと変えないので、同じゲノム（と同じ DNA）なら前に数えた派生値を使いまわす（結果は同じ・読むだけで使う）
const TRAITS = new WeakMap();
export function traits(g0) {
  const c = TRAITS.get(g0);
  if (c && c.dna === g0.dna) return c.t;
  const t = traitsOf(g0);
  TRAITS.set(g0, { dna: g0.dna, t });
  return t;
}
function traitsOf(g0) {
  const g = withGenes(g0), d = g.dna;
  if (d.parts) return partBased(g, d);
  const fin = d.finDev ?? 0;
  const aquatic = clamp(Math.max(fin, d.bodyPlan === 'blob' ? 0.35 : 0, (d.tentacleDev ?? 0) * 0.3), 0, 1);
  const buoyancy = clamp(d.bodyPlan === 'floater' ? 0.85 : (d.wingDev ?? 0) * 0.7, 0, 1);
  const legs = ['blob', 'floater', 'plantoid', 'crystal'].includes(d.bodyPlan) ? 0 : d.legDev ?? 0;
  const mobility = clamp(Math.max(legs, buoyancy * 0.8, fin * 0.6), 0, 1);
  const arms = (d.armDev ?? 0) * clamp((d.armCount ?? 2) / 2, 0.5, 1.3);
  const manipulation = clamp(Math.max(arms, (d.tentacleDev ?? 0) * 0.8, g.symbiosis * 0.6), 0, 1);
  const organs = ['armDev', 'legDev', 'eyeDev', 'wingDev', 'tailDev', 'tentacleDev', 'finDev', 'hornDev'].reduce((s, k) => s + (d[k] ?? 0), 0);
  const size = ((d.bodyW ?? 0.5) + (d.bodyH ?? 0.5)) / 2;
  const sapience = clamp(g.brainPotential * 0.5 + g.cooperation * 0.25 + manipulation * 0.25, 0, 1);
  const eye = (d.eyeDev ?? 0) >= 0.15 ? d.eyeDev : 0;
  const detect = clamp(eye * (0.6 + 0.2 * (d.eyeCount ?? 1)), 0, 1);
  const defense = clamp((d.hornDev ?? 0) * 0.55 + size * 0.25 + (d.bodyPlan === 'crystal' ? 0.35 : 0) + g.builder * 0.2, 0, 1);
  const speed = clamp(mobility * 0.75 + (d.tailDev ?? 0) * 0.2 + (d.wingDev ?? 0) * 0.15, 0, 1);
  const colorful = clamp(((d.sat ?? 50) - 30) / 45 * 0.7 + (d.pattern && d.pattern !== 'none' ? 0.3 : 0), 0, 1);
  return {
    aquatic, buoyancy, legs, mobility, manipulation, organCost: organs, size, sapience,
    detect, defense, speed, colorful, camo: 1 - colorful, meat: g.meat, toxin: g.toxin, photo: g.photo, builder: g.builder, decomp: g.decomp ?? 0,
    ...ways(g, speed, buoyancy, fin),
  };
}
