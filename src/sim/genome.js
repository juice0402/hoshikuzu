// 系統のゲノム（03 の 2・5）：見た目の DNA（src/art/creature.js）＋ 見えない遺伝子（耐性・呼吸・食べ方・毒・光合成・共生・すみか作り・知能の素）
// 器官の発達度は見た目と働きの両方に使う＝退化も発達も絵に出る。ルール版4：目・角・しっぽ・色・模様にも働き（traits）
// 変異は向きを決めずランダム（ときどき大きく跳ぶ）。どれが残るかは、生き物どうしの関係と環境（ecology.js・world.js）が決める
import { makeRng, clamp } from '../core/rng.js';
import { randomDNA, mutate as mutateDNA, drawCreature, plainDna } from '../art/creature.js';
import { partsFromDna, syncDevs, partTraits, mutateParts, mixParts, growPart, partSize, partsSig, dropIdle } from './body.js';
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
// ルール版16：前のセーブの系統から、はたらかない（絵に出ない）首・くちばしをとる（絵は同じ・かわらなければ同じ物を返す）
export function withoutIdle(g) { const P = dropIdle(g.dna?.parts, g.dna?.bodyPlan); return P === g.dna?.parts ? g : { ...g, dna: syncDevs({ ...g.dna, parts: P }) }; }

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
// ルール版14：体型の大きな変異の行き先。PLAN_TO はいつも・PLAN_MORE は体の条件（moreOk）がそろった時だけ
const PLAN_TO = { blob: ['quad', 'floater', 'plantoid', 'fish', 'serpent'], floater: ['blob', 'biped', 'fish'], quad: ['biped', 'blob', 'serpent', 'avian'], biped: ['quad', 'floater', 'avian'], plantoid: ['blob', 'crystal'], crystal: ['plantoid', 'quad'],
  serpent: ['quad', 'blob', 'fish'], avian: ['biped', 'quad'], fish: ['blob', 'serpent', 'quad'],
  insect: ['blob', 'quad', 'biped'], theropod: ['biped', 'quad', 'avian'], hopper: ['quad', 'biped', 'fish'], digger: ['quad', 'blob', 'serpent'], bat: ['avian', 'quad', 'floater'], fluff: ['floater', 'quad', 'blob'] };
const PLAN_MORE = { blob: ['insect', 'digger', 'fluff'], floater: ['bat', 'fluff'], quad: ['insect', 'theropod', 'hopper', 'digger', 'bat', 'fluff'], biped: ['theropod', 'hopper', 'insect'],
  serpent: ['digger'], avian: ['bat', 'theropod'], fish: ['hopper'] };
//   虫＝小さい体・恐竜の二足＝大きい体・はねる子＝よく育った脚・もぐる子＝すみか作りが少し強い・コウモリ＝翼がある・けだま＝寒さが好き
function moreOk(plan, g) {
  const d = g.dna, sz = ((d.bodyW ?? 0.5) + (d.bodyH ?? 0.5)) / 2, has = (t, v) => partSize(d.parts || [], t) >= v;
  switch (plan) {
    case 'insect': return sz <= 0.4;
    case 'theropod': return sz >= 0.6;
    case 'hopper': return has('leg', 0.4);
    case 'digger': return (g.builder ?? 0) >= 0.25;
    case 'bat': return has('wing', 0.3);
    case 'fluff': return (g.tempCenter ?? 15) <= 0;
    default: return false;
  }
}
const WALKERS = { quad: 2, biped: 1, avian: 1, insect: 3, theropod: 1, hopper: 2, digger: 2, fluff: 1 }; // 歩く体になった時に生える脚（対の数）

// ルール版17：町の家畜が野生にもどった子（ノラ）：体はそのまま、少しふっくら・群れやすく・ふえやすく・おだやか（形と部位は同じ＝見てわかる親子）
export function feralGenome(g0) {
  const g = withGenes(g0), d = g.dna;
  return {
    ...g, herd: r2(clamp((g.herd ?? 0) + 0.15, 0, 1)), cooperation: r2(clamp((g.cooperation ?? 0) + 0.05, 0, 1)), birthRate: Math.round((g.birthRate ?? 0.1) * 1.08 * 1e4) / 1e4, meat: r2(clamp((g.meat ?? 0) - 0.05, 0, 1)),
    dna: { ...d, bodyW: r2(clamp((d.bodyW ?? 0.5) + 0.05, 0, 1)), bodyH: r2(clamp((d.bodyH ?? 0.5) + 0.03, 0, 1)) },
  };
}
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
    // ルール版13：ヘビ（脚をなくした体・軟体がのびた体）・鳥（二足や四足が かるくなった体）・魚（軟体・浮く体が泳ぐ体に）へも
    // ルール版14：体型 その2 は 体の条件がそろった時だけ（PLAN_MORE）。もどる道もある
    const plan = r.pick([...(PLAN_TO[c.dna.bodyPlan] || ['quad', 'blob']), ...(PLAN_MORE[c.dna.bodyPlan] || []).filter((k) => moreOk(k, c))]);
    c.dna = { ...c.dna, bodyPlan: plan };
    if (WALKERS[plan] && !c.dna.parts.some((x) => x.t === 'leg')) c.dna.parts.push({ t: 'leg', n: WALKERS[plan], s: 0.3, at: 'under', sym: 1 }); // 歩く体になると脚が生える
  }
  c.dna = syncDevs({ ...c.dna, parts: dropIdle(c.dna.parts, c.dna.bodyPlan) }); // ルール版16：体型が変わった子・新しく生えた部位でも、はたらかない（絵に出ない）首・くちばしは受けつがない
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
  const speed = clamp(mobility * 0.75 + b.tail * 0.2 + b.buoyancy * 0.15 - b.shell * 0.25 + b.jump * 0.15, 0, 1); // ルール版14：はねる子は にげ足が速い
  const colorful = clamp(((d.sat ?? 50) - 30) / 45 * 0.7 + (d.pattern && d.pattern !== 'none' ? 0.3 : 0) + b.show - b.hide, 0, 1);
  return {
    aquatic: b.aquatic, buoyancy: b.buoyancy, legs: b.legs, mobility, manipulation, organCost: b.upkeep, size, sapience, parts: b.count, neck: b.neck, beak: b.beak, // neck・beak：ルール版13
    detect: clamp(b.detect + (g.meat > 0.5 ? b.lamp * 0.2 : 0), 0, 1), defense, speed, colorful, camo: 1 - colorful, meat: g.meat, toxin: g.toxin, photo: g.photo, builder: g.builder, decomp: g.decomp ?? 0, // 光る器官で えものを さそう（ルール版14）
    fur: b.fur, burrow: b.burrow, plate: b.plate, lamp: b.lamp, heads: b.heads, // ルール版14：毛（寒さ）・もぐる（土の中は気温が おだやか）・背中の板（暑さ）・光る器官・頭の数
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
const LEGLESS = ['blob', 'floater', 'plantoid', 'crystal', 'serpent', 'fish'];
const hueMix = (a, b, t) => Math.round(((((a ?? 0) + (((((b ?? 0) - (a ?? 0)) % 360) + 540) % 360 - 180) * t) % 360) + 360) % 360);
const fixLegs = (d) => {
  if (d.parts) { const P = dropIdle(d.parts, d.bodyPlan), parts = !LEGLESS.includes(d.bodyPlan) && !P.some((x) => x.t === 'leg') ? [...P, { t: 'leg', n: d.bodyPlan === 'quad' ? 2 : 1, s: 0.3, at: 'under', sym: 1 }] : P; return syncDevs({ ...d, parts }); } // ルール版16：はたらかない首・くちばしは受けつがない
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
  const legs = LEGLESS.includes(d.bodyPlan) ? 0 : d.legDev ?? 0;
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
    aquatic, buoyancy, legs, mobility, manipulation, organCost: organs, size, sapience, neck: 0, beak: 0,
    detect, defense, speed, colorful, camo: 1 - colorful, meat: g.meat, toxin: g.toxin, photo: g.photo, builder: g.builder, decomp: g.decomp ?? 0,
    ...ways(g, speed, buoyancy, fin),
  };
}

// ルール版13：高い木にとどくか（首が長いと とどく）・とげの草を食べられるか（くちばしで ついばむ）。world.js の plantReach と pulse.js の envOf が使う
export const reachOf = (t) => clamp(t.size * 1.1 + t.buoyancy * 0.9 + (t.legs > 0.6 ? 0.15 : 0) + (t.neck || 0) * 0.8, 0, 1);
export const thornOk = (t) => clamp(t.defense * 1.3 + (t.beak || 0) * 0.8, 0, 1);

// ---- ルール版11（12/10）：見た目が環境に合っていく（同じ系統のまま・名前も同じ・見た目の DNA の ad をふやす＝窓の絵を描きなおす）----
//   kind ごとに、見てわかる所（体の大きさ・部位・色）と、はたらき（気温の好み・守り・見つける・泳ぐ・歩く）を同じ向きに少し変える
//   どれがえらばれるかは pulse.js の adaptWeights（すむ所の寒さ・暑さ・かわき・暗さ・かられる・かる・水）
export const ADAPT_KINDS = ['big', 'frill', 'pale', 'slim', 'bright', 'shell', 'spikes', 'horns', 'camo', 'eyes', 'fins', 'legs', 'neck', 'beak', 'plates', 'lamp', 'soot', 'fair']; // soot・fair：ルール版18（すすの土地で暗く・すすが流れると明るくもどる）・neck・beak：ルール版13（高い木・とげの草）・plates・lamp：ルール版14（暑さ・暗さ）
const ADAPT_PART = { frill: 'frill', shell: 'shell', spikes: 'spike', horns: 'horn', eyes: 'eye', fins: 'fin', legs: 'leg', neck: 'neck', beak: 'beak', plates: 'plate', lamp: 'lamp' };
export const adaptRoom = (g, kind) => { // まだ その向きに変われる余地があるか
  const d = g.dna;
  switch (kind) {
    case 'big': return (d.grow || 0) < 3;
    case 'slim': return (d.grow || 0) > -2 && (d.bodyW ?? 0.5) > 0.2;
    case 'eyes': return (partSize(d.parts || [], 'eye') < 0.95 || (d.parts || []).filter((x) => x.t === 'eye' && x.at === 'head').reduce((a, x) => a + x.n, 0) < 3) && seen(g, kind);
    // ルール版13：色の変わり方は 絵の色の はば（palette.js：明るさ 38〜62・あざやかさ 25〜80）の中だけ（はばの外では絵が変わらず、AIのことばとずれた）
    case 'pale': return (d.light ?? 50) < 62 || (d.sat ?? 50) > 25;
    case 'bright': return (d.sat ?? 50) < 80;
    case 'camo': return (d.sat ?? 50) > 25;
    case 'soot': return (d.light ?? 50) > 42; // ルール版18：絵の明るさの はば（38〜）の中で暗くなれる
    case 'fair': return (d.sootN || 0) > 0 && (d.light ?? 50) < 62; // ルール版18：すすで暗くなった分だけ もどる
    case 'legs': return !LEGLESS.includes(d.bodyPlan) && partSize(d.parts || [], 'leg') < 1 && seen(g, kind);
    default: return partSize(d.parts || [], ADAPT_PART[kind]) < 0.95 && seen(g, kind);
  }
};
// 部位の変化が窓の絵で見えるか（体型によっては描かれない部位がある＝AIが「角が のびてきたね」と言っても絵が同じ、をなくす）：
//   前とあとの絵（32×32・はじめのこま）で、ちがうドットが ADAPT_SEEN こ以上
export const ADAPT_SEEN = 6;
const SEEN = new Map();
function seen(g, kind) {
  const key = `${g.dna.seed}|${g.dna.ad || 0}|${kind}|${partsSig(g.dna.parts || [])}|${g.dna.bodyPlan}`;
  if (SEEN.has(key)) return SEEN.get(key);
  const a = drawCreature(plainDna(g.dna), 0).pixels, b = drawCreature(plainDna(adaptGenome(g, kind).dna), 0).pixels; // ルール版19：つり合い（見た目だけ）は のぞいて くらべる＝しくみは前と同じ
  let n = 0; for (let y = 0; y < a.length; y++) for (let x = 0; x < a[y].length; x++) if (a[y][x] !== (b[y]?.[x] ?? 0)) n++;
  if (SEEN.size > 2000) SEEN.clear();
  SEEN.set(key, n >= ADAPT_SEEN);
  return n >= ADAPT_SEEN;
}
const addEye = (P0) => { const P = P0.map((x) => ({ ...x })), e = P.find((x) => x.t === 'eye' && x.at === 'head'); if (e) e.n += 1; else P.push({ t: 'eye', n: 1, s: 0.5, at: 'head', sym: 0 }); return P; };
export function adaptGenome(g0, kind, T = null) {
  const g = withGenes(g0), d = { ...g.dna, parts: (g.dna.parts || []).map((x) => ({ ...x })) }, c = { ...g, dna: d };
  const toward = (by) => { if (T != null) c.tempCenter = Math.round(c.tempCenter + clamp(T - c.tempCenter, -by, by)); }; // 気温の好みも すむ所へ
  switch (kind) {
    case 'big': d.bodyW = r2(clamp((d.bodyW ?? 0.5) + 0.25, 0, 1)); d.bodyH = r2(clamp((d.bodyH ?? 0.5) + 0.2, 0, 1)); d.grow = Math.min(3, (d.grow || 0) + 1); toward(COEF.adaptTemp); break; // grow：窓で描く大きさ（critters.js）
    case 'slim': d.bodyW = r2(clamp((d.bodyW ?? 0.5) - 0.25, 0.08, 1)); d.bodyH = r2(clamp((d.bodyH ?? 0.5) - 0.08, 0.1, 1)); d.grow = Math.max(-2, (d.grow || 0) - 1); toward(COEF.adaptTemp); break;
    case 'pale': d.light = Math.round(clamp((d.light ?? 50) + 14, 20, 84)); d.sat = Math.round(clamp((d.sat ?? 50) - 16, 8, 95)); toward(COEF.adaptTemp * 0.5); break;
    case 'bright': d.sat = Math.round(clamp((d.sat ?? 50) + 20, 8, 95)); d.light = Math.round(clamp((d.light ?? 50) + 4, 20, 84)); break;
    case 'camo': d.sat = Math.round(clamp((d.sat ?? 50) - 20, 8, 95)); d.light = Math.round(clamp((d.light ?? 50) + (50 - (d.light ?? 50)) * 0.5, 20, 84)); break;
    case 'soot': d.light = Math.round(clamp((d.light ?? 50) - 12, 20, 84)); d.sat = Math.round(clamp((d.sat ?? 50) - 8, 8, 95)); d.sootN = (d.sootN || 0) + 1; break; // ルール版18
    case 'fair': d.light = Math.round(clamp((d.light ?? 50) + 12, 20, 84)); d.sat = Math.round(clamp((d.sat ?? 50) + 8, 8, 95)); d.sootN = (d.sootN || 0) - 1; break;
    case 'frill': d.parts = growPart(d.parts, 'frill', 0.4); toward(COEF.adaptTemp * 0.5); break;
    case 'eyes': { const e = (d.parts || []).filter((x) => x.t === 'eye' && x.at === 'head').reduce((a, x) => a + x.n, 0); d.parts = partSize(d.parts, 'eye') >= 0.6 && e < 3 ? addEye(d.parts) : growPart(d.parts, 'eye', 0.4); break; } // 目：大きく、大きい時は1つふえる
    case 'lamp': if (d.bodyPlan === 'insect' && !d.parts.some((x) => x.t === 'lamp')) d.parts.push({ t: 'lamp', n: 1, s: 0.5, at: 'tail', sym: 0 }); else d.parts = growPart(d.parts, 'lamp', 0.45); break; // 虫は おしりが光る（ホタル）・ほかは頭の ちょうちん
    default: d.parts = growPart(d.parts, ADAPT_PART[kind], kind === 'spikes' ? 0.35 : 0.45);
  }
  c.dna = { ...syncDevs(d), ad: (g.dna.ad || 0) + 1 };
  return c;
}
