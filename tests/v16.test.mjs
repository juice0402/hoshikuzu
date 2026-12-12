// ルール版16（12/12 しょーくん「バランスの残り」）：
//   浮く体はただではない（しょーくん「ばらけさせる」）・温めても冬はきびしいまま（「季節は残す」）・はたらかない（絵に出ない）首・くちばしは子に受けつがない。くらべた数は docs/LONGRUN.md
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RULE_VERSION } from '../src/sim/params.js';
import { drawCreature, randomDNA, BODY_PLANS, NEW_PLANS } from '../src/art/creature.js';
import { partsFromDna, syncDevs, partTraits, NECKY, BEAKLESS, idlePart } from '../src/sim/body.js';
import { withGenes, mutateGenome, fuseGenome, takeoverGenome } from '../src/sim/genome.js';
import { createUniverse, step, act, checkInvariants, derive } from '../src/sim/world.js';
import { seasonMap } from '../src/sim/nature.js';

test('ルール版は16', () => assert.equal(RULE_VERSION, 16));

const LEGLESS = ['blob', 'floater', 'plantoid', 'crystal', 'serpent', 'fish'];
const PART = { neck: { t: 'neck', n: 1, s: 0.8, at: 'front', sym: 0 }, beak: { t: 'beak', n: 1, s: 0.8, at: 'head', sym: 0 } };
const make = (plan, seed, extra = []) => {
  const d0 = { ...randomDNA(seed), bodyPlan: plan };
  d0.legDev = LEGLESS.includes(plan) ? 0 : Math.max(0.3, d0.legDev);
  return syncDevs({ ...d0, parts: [...partsFromDna(d0).filter((x) => x.t !== 'neck' && x.t !== 'beak'), ...extra] });
};
const G = (dna, o = {}) => withGenes({ dna, tempCenter: 15, tempWidth: 20, birthRate: 0.5, brainPotential: 0.2, cooperation: 0.2, symbiosis: 0, mutationRate: 0.5, meat: 0.1, toxin: 0, photo: 0, parasite: 0, builder: 0, ...o });
const diff = (a, b) => { let n = 0; a.pixels.forEach((row, y) => row.forEach((v, x) => { if (v !== b.pixels[y][x]) n++; })); return n; };
const idleOf = (d) => (d.parts || []).filter((x) => idlePart(x.t, d.bodyPlan));

test('しくみの「はたらく首・くちばし」と、絵の「描かれる首・くちばし」は同じ体型', () => {
  for (const plan of [...BODY_PLANS, ...NEW_PLANS]) for (const t of ['neck', 'beak']) {
    let shown = 0;
    for (let i = 0; i < 6; i++) { const a = make(plan, `v16-vis-${i}`), b = syncDevs({ ...a, parts: [...a.parts, PART[t]] }); if (diff(drawCreature(a, 0), drawCreature(b, 0)) >= 3) shown++; }
    assert.equal(shown > 0, !idlePart(t, plan), `${plan} の ${t}：描かれる ${shown}/6`);
  }
  assert.ok(NECKY.length >= 5 && BEAKLESS.length === 2);
});

test('体型が変わった子・新しく生えた部位でも、はたらかない首・くちばしは受けつがない', () => {
  let changed = 0, kept = 0;
  for (const plan of ['quad', 'biped', 'avian', 'serpent', 'theropod', 'blob', 'floater', 'fish', 'plantoid', 'crystal']) {
    const g = G(make(plan, `v16-mut-${plan}`, [PART.neck, PART.beak]));
    for (let i = 0; i < 300; i++) {
      const c = mutateGenome(g, `k${i}`, 3);
      assert.deepEqual(idleOf(c.dna), [], `${plan} → ${c.dna.bodyPlan}`);
      if (c.dna.bodyPlan !== plan) changed++;
      if (NECKY.includes(c.dna.bodyPlan) && c.dna.parts.some((x) => x.t === 'neck')) kept++;
    }
  }
  assert.ok(changed > 50, `体型の変わった子 ${changed}`);
  assert.ok(kept > 100, '首がはたらく体型の子は、首をそのまま受けつぐ');
});

test('まざる子・のっとった子も、はたらかない首・くちばしは受けつがない', () => {
  const a = G(make('quad', 'v16-fa', [PART.neck, PART.beak])), b = G(make('crystal', 'v16-fb', [PART.beak])), c = G(make('blob', 'v16-fc'));
  for (let i = 0; i < 120; i++) {
    for (const k of [fuseGenome(a, b, `f${i}`), fuseGenome(b, a, `g${i}`), fuseGenome(c, a, `h${i}`), takeoverGenome(c, a, `t${i}`), takeoverGenome(a, b, `u${i}`)]) assert.deepEqual(idleOf(k.dna), [], k.dna.bodyPlan);
  }
});

test('前のセーブ（ルール版15）：はたらかない首・くちばしは とれて、絵は同じ・そのまま続く', () => {
  const s = createUniverse('v16-old');
  for (let i = 0; i < 300; i++) act(s, 'gather');
  step(s); act(s, 'form', 'ice'); step(s);
  for (let i = 0; i < 400 && !s.lineages.length; i++) step(s, 12);
  assert.ok(s.lineages.length, '命がいる');
  const L = s.lineages[0], plan = L.genome.dna.bodyPlan;
  L.genome = { ...L.genome, dna: syncDevs({ ...L.genome.dna, bodyPlan: 'blob', parts: [...L.genome.dna.parts, PART.neck] }) };
  const before = drawCreature(L.genome.dna, 0);
  s.ruleVersion = 15;
  step(s);
  assert.equal(s.ruleVersion, RULE_VERSION);
  assert.deepEqual(idleOf(L.genome.dna), [], `${plan} → blob の首`);
  assert.equal(diff(before, drawCreature(L.genome.dna, 0)), 0, '絵は同じ');
  for (let i = 0; i < 50; i++) step(s, 12);
  assert.deepEqual(checkInvariants(s), []);
});

// ---- 季節は残す（しょーくん「連打しても冬は冬らしく」）----
const bornTilt = (seed, tilt = 30) => {
  const s = createUniverse(seed);
  for (let i = 0; i < 300; i++) act(s, 'gather');
  step(s); act(s, 'form', 'rock'); step(s); s.planet.tilt = tilt;
  for (let i = 0; i < 60; i++) step(s, 12);
  return s;
};
const landW = (p) => { const SM = seasonMap(p, derive(p)); const xs = p.regions.filter((g) => !g.ocean && SM.r[g.id].amp >= 0.3).map((g) => SM.r[g.id].W); return xs.reduce((a, x) => a + x, 0) / Math.max(1, xs.length); };
test('温めた分（heatBias のプラス）は冬のきびしさ W に入れない：温める連打でも冬はきびしいまま・冷やすと きびしくなる', () => {
  const s = bornTilt('v16-season'), p = s.planet, w0 = landW(p);
  assert.ok(w0 > 0.1, `季節の強い陸の冬 ${w0.toFixed(2)}`);
  const shift = (dt) => { const q = structuredClone(p); q.heatBias = dt; q.regions.forEach((g) => { g.temperature += dt; }); return landW(q); };
  assert.ok(Math.abs(shift(20) - w0) < 1e-9, `温めた星の冬 ${shift(20).toFixed(3)} と ${w0.toFixed(3)}`);
  assert.ok(shift(-20) > w0, '冷やすと冬はきびしい');
  const q = structuredClone(p); q.regions.forEach((g) => { g.temperature += 20; }); // 温める以外（星の気候そのもの）で暖かい星は、冬がおだやか（前と同じ）
  assert.ok(landW(q) < w0);
});

// ---- 浮遊をばらけさせる（しょーくん「ばらけさせる」）：浮く体はただではない ----
test('浮く体（浮遊）も翼と同じく、体と殻が重いほど浮きにくく、浮き袋のぶんエネルギーがいる', () => {
  const d = (o) => syncDevs({ ...make('floater', 'v16-fl'), ...o });
  const small = partTraits(d({ bodyW: 0.3, bodyH: 0.3 }), 0.3), mid = partTraits(d({ bodyW: 0.5, bodyH: 0.5 }), 0.5), big = partTraits(d({ bodyW: 0.9, bodyH: 0.9 }), 0.9);
  assert.equal(small.buoyancy, 0.85); assert.equal(mid.buoyancy, 0.85); // ふつうの大きさまでは前と同じ
  assert.ok(big.buoyancy < 0.7, `大きい浮遊 ${big.buoyancy.toFixed(2)}`);
  const shell = partTraits(syncDevs({ ...d({ bodyW: 0.5, bodyH: 0.5 }), parts: [...d({}).parts, { t: 'shell', n: 1, s: 0.8, at: 'top', sym: 0 }] }), 0.5);
  assert.ok(shell.buoyancy < mid.buoyancy, '殻が重いと浮きにくい');
  const blob = partTraits(syncDevs({ ...d({ bodyW: 0.5, bodyH: 0.5 }), bodyPlan: 'blob' }), 0.5);
  assert.ok(mid.upkeep - blob.upkeep > 0.8, `浮き袋のエネルギー ${(mid.upkeep - blob.upkeep).toFixed(2)}`);
  assert.ok(big.upkeep > mid.upkeep, '大きいほど浮き袋も大きい');
});

test('はじめの命の半分は浮遊でも、陸と星ぜんたいで浮遊ばかりにならない（いくつもの星で・浮遊も残る）', () => {
  let fl = 0, stars = 0, seen = 0;
  for (let i = 0; i < 12; i++) {
    const s = createUniverse(`v16-float-${i}`);
    for (let j = 0; j < 300; j++) act(s, 'gather');
    step(s); act(s, 'form', ['rock', 'ice', 'mystic'][i % 3]); step(s);
    while (s.tick < 3000) step(s, 12);
    let a = 0, f = 0;
    for (const L of s.lineages) { if (L.extinct) continue; const n = Object.values(L.pops).reduce((x, y) => x + y, 0); a += n; if (L.genome.dna.bodyPlan === 'floater') f += n; }
    if (a > 50) { stars++; fl += f / a; if (f > 0) seen++; }
  }
  assert.ok(stars >= 8, `命のある星 ${stars}`);
  assert.ok(fl / stars < 0.25, `浮遊の割合の平均 ${(fl / stars).toFixed(2)}（ルール版15 は 0.35）`);
  assert.ok(seen >= 2, `浮遊のいる星 ${seen}`);
});
