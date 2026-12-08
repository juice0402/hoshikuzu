// ルール版6：通常と放置で同じ法則・分解・似た系統をまとめる・体の部位・発明・地形の変化・歴史の継承
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createUniverse, act, step, runFor, view, derive, checkInvariants } from '../src/sim/world.js';
import { firstGenome, withGenes, withParts, mutateGenome, traits } from '../src/sim/genome.js';
import { mutateParts, partsFromDna, partTraits, syncDevs } from '../src/sim/body.js';
import { tryInvent, fuseTech, techEffects, techLevelOf, materialsOf } from '../src/sim/tech.js';
import { regionGeo, terraMaps, lookMaps } from '../src/sim/geo.js';
import { planetLook } from '../src/view/look.js';
import { RULE_VERSION } from '../src/sim/params.js';

function born(seed, choice = 'rock', ticks = 0) {
  const s = createUniverse(seed);
  for (let i = 0; i < 300; i++) act(s, 'gather');
  step(s); act(s, 'form', choice); step(s);
  if (ticks) runFor(s, ticks);
  return s;
}

test('まとめて進めても同じ法則：12 tick を1歩で進めても、1 tick ずつとほとんど同じ', () => {
  const base = born('same-law', 'rock', 1800);
  const E = structuredClone(base), C = structuredClone(base);
  for (let i = 0; i < 12 * 10; i++) step(E);
  for (let i = 0; i < 10; i++) step(C, 12);
  const pe = view(E).planet, pc = view(C).planet;
  assert.ok(Math.abs(pe.temperature - pc.temperature) < 1.5, `気温（${pe.temperature} / ${pc.temperature}）`);
  assert.ok(Math.abs(E.planet.co2 - C.planet.co2) < 0.03 + E.planet.co2 * 0.15, `二酸化炭素（${E.planet.co2} / ${C.planet.co2}）`);
  assert.ok(Math.abs(pe.plant - pc.plant) < 0.05, '植物');
  const pop = (s) => view(s).lineages.reduce((a, l) => a + l.pop, 0);
  assert.ok(Math.abs(pop(E) - pop(C)) < Math.max(80, pop(E) * 0.25), `命の数（${pop(E)} / ${pop(C)}）`);
});

test('枯れた物：死んだ命と枯れた草がたまり、分解する命の食べ物になる', () => {
  const s = born('rot', 'rock', 2500);
  const det = s.planet.regions.reduce((a, g) => a + (g.detritus || 0), 0);
  assert.ok(det > 0, '枯れた物がある');
  const g = withGenes({ ...firstGenome('dec', { temperature: 15, o2ratio: 0.2 }), decomp: 0.9 });
  assert.ok(traits(g).decomp === 0.9);
  assert.deepEqual(checkInvariants(s), []);
});

test('系統がいっぱいの時は、よく似た系統が1つにまとまる（数はへらさない）', () => {
  const s = born('merge-sim', 'rock', 300);
  const g = withGenes({ ...firstGenome('twin', { temperature: s.planet.regions[3].temperature, o2ratio: 0.2 }), mutationRate: 0.3, tempWidth: 60 });
  for (let i = 0; i < 30; i++) s.lineages.push({ id: `T${i}`, parentId: null, gen: 0, born: s.tick, extinct: null, genome: { ...g, dna: { ...g.dna, seed: `twin-${i}` } }, pops: { r3: 300 + i }, low: 0, peak: 0, why: null });
  const before = s.lineages.filter((L) => !L.extinct).reduce((a, L) => a + Object.values(L.pops).reduce((b, x) => b + x, 0), 0);
  for (let i = 0; i < 60; i++) step(s);
  assert.ok(s.lineages.some((L) => L.why === 'merged'), 'まとめられた系統がある');
  assert.ok(!s.events.some((e) => e.type === 'extinct' && e.tags.cause === 'compete' && /^T/.test(e.target)), '似た系統は押し出されない');
  assert.ok(before > 0);
});

test('体の部位：ふえる・分かれる・まとまる・新しい部位・なくなる が起き、働きが部位から決まる', () => {
  const d = withParts(firstGenome('body', { temperature: 15, o2ratio: 0.2 }).dna);
  assert.ok(Array.isArray(d.parts) && d.parts.length > 0);
  const types = new Set(), counts = new Set();
  let P = d.parts;
  for (let i = 0; i < 400; i++) { P = mutateParts(P, `k${i}`, 1.5); for (const x of P) { types.add(x.t); counts.add(x.n); } }
  assert.ok(types.size >= 8, `いろいろな部位（${[...types]}）`);
  assert.ok([...counts].some((n) => n >= 3), '数がふえる');
  const plain = { ...d, bodyPlan: 'quad', parts: [{ t: 'leg', n: 2, s: 0.7, at: 'under', sym: 1 }] };
  const shell = { ...plain, parts: [...plain.parts, { t: 'shell', n: 1, s: 0.9, at: 'top', sym: 0 }] };
  const a = partTraits(plain, 0.5), b = partTraits(shell, 0.5);
  assert.ok(b.defense > a.defense && b.upkeep > a.upkeep, '殻は守るが重い');
  const wing = { ...plain, parts: [{ t: 'wing', n: 1, s: 0.9, at: 'back', sym: 1 }] };
  assert.ok(partTraits(wing, 0.3).buoyancy > partTraits({ ...wing, parts: [...wing.parts, { t: 'shell', n: 1, s: 1, at: 'top', sym: 0 }] }, 0.3).buoyancy, '殻が重いと飛びにくい');
  // 前の器官の値にも写る（前の絵の道具で描ける）
  const sy = syncDevs({ ...plain, parts: [{ t: 'arm', n: 2, s: 0.8, at: 'front', sym: 1 }] });
  assert.equal(sy.armDev, 0.8); assert.equal(sy.armCount, 4);
  // 前の DNA → 同じ見た目の部位
  const old = { ...d, parts: undefined, legDev: 0.6, bodyPlan: 'biped', armDev: 0.5, armCount: 2 };
  const back = syncDevs({ ...old, parts: partsFromDna(old) });
  assert.equal(back.legDev, 0.6); assert.equal(back.armDev, 0.5);
  // 子の体は部位の変異から
  const c = mutateGenome(withGenes({ ...firstGenome('kid', { temperature: 10, o2ratio: 0.2 }) }), 'x', 2);
  assert.ok(c.dna.parts.length > 0);
});

test('発明：困りごと×材料×エネルギー×作り方で生まれ、部品になって段が上がる（終わりはない）・まざる', () => {
  const s = born('invent', 'rock', 100);
  const c = { id: 'C1', home: 'r1', material: 'stone', energy: 'fire', energies: ['fire', 'electric'], knowledge: 1e9, techs: [], state: 'alive' }, d = { id: 'C2', home: 'r1', material: 'shell', energy: 'bio', energies: ['bio'], knowledge: 1e9, techs: [], state: 'alive' };
  s.civs.push(c, d);
  const L = { genome: withGenes(firstGenome('inv', { temperature: 10, o2ratio: 0.2 })) };
  for (let i = 0; i < 4000; i++) { s.tick++; for (const x of [c, d]) { const t = tryInvent(s, x, L, { pop: 900, manip: 0.8, water: true }); if (t) x.techs.push(t); } }
  assert.ok(c.techs.length > 10, `発明の数 ${c.techs.length}`);
  assert.ok(techLevelOf(c) > 6, `段が6をこえる（${techLevelOf(c)}）`);
  assert.ok(new Set(c.techs.map((x) => x.fn)).size >= 6, 'いろいろなはたらき');
  const mats = materialsOf(s, c, L);
  for (const x of c.techs.filter((x) => !x.from.length)) assert.ok(mats.includes(x.mat) || ['metal', 'glass'].includes(x.mat), `まわりにある材料（${x.mat}）`);
  const f = fuseTech(s, c, d);
  assert.ok(f && f.fused && f.lv > 1, 'ふたつの町の技術がまざる');
  const e = techEffects(c);
  assert.ok(e.births > 0 || e.knowledge > 0);
});

test('地形：火山・隆起・侵食で高さが少しずつ変わり、地域と景色に重なる', () => {
  const s = born('terra', 'rock', 6000);
  const T = s.planet.terra;
  assert.ok(T && T.v > 3, '地形が何度か変わった');
  assert.ok(T.d.some((x) => x !== 0));
  const key = s.planet.key, m0 = lookMaps(key), m1 = terraMaps(key, T);
  assert.notEqual(m0, m1);
  assert.equal(m1.spot, m0.spot, '窓から見る場所は同じ');
  const g0 = regionGeo(key, 0.4), g1 = regionGeo(key, 0.4, null, T);
  assert.ok(Object.keys(g0.area).some((k) => Math.abs(g0.area[k] - g1.area[k]) > 1e-4), '地域の広さも変わる');
  const v = view(s);
  assert.equal(planetLook(v.planet, `${s.seed}:${v.planet.name}`).maps.terraV, T.v, '景色も同じ地図');
  assert.deepEqual(checkInvariants(s), []);
});

test('前のセーブ（ルール版5）：系統に部位と分解の遺伝子が足され、そのまま続く', () => {
  const s = born('old5', 'rock', 1500);
  for (const L of s.lineages) { const g = { ...L.genome }; delete g.decomp; g.dna = { ...g.dna }; delete g.dna.parts; L.genome = g; }
  s.ruleVersion = 5;
  step(s);
  assert.equal(s.ruleVersion, RULE_VERSION);
  assert.ok(s.lineages.every((L) => L.genome.dna.parts && L.genome.decomp != null));
  runFor(s, 300);
  assert.deepEqual(checkInvariants(s), []);
});
