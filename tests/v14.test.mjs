// ルール版14（12/10 しょーくん「生き物をふやす」）：
//   体型 その2（虫・恐竜の二足・はねる子・もぐる子・コウモリ・けだま）は 体の条件がそろうと進化で出る／背中の板（暑さ）・光る器官（暗さ）・首が2つで頭が2つ
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RULE_VERSION } from '../src/sim/params.js';
import { drawCreature, randomDNA, inspect, FRAMES, NEW_PLANS, BODY_PLANS, GROUND, isGrounded, motionOf, MOTIONS } from '../src/art/creature.js';
import { partsFromDna, syncDevs, partTraits, mutateParts } from '../src/sim/body.js';
import { traits, adaptGenome, adaptRoom, withGenes, mutateGenome, ADAPT_KINDS } from '../src/sim/genome.js';
import { createUniverse, step, act } from '../src/sim/world.js';
import { ADAPT_SAY, PLAN_TL, fontOK } from '../src/view/assistant.js';
import { ADAPT_INFO } from '../src/view/creature-info.js';
import { rootName, nameText } from '../src/sim/naming.js';

const PLANS14 = ['insect', 'theropod', 'hopper', 'digger', 'bat', 'fluff'];
test('ルール版は14より上（14の体型 その2 は15でもつづく）', () => assert.ok(RULE_VERSION >= 14));

const P = (t, o = {}) => ({ t, n: 1, s: 0.7, at: { neck: 'front', beak: 'head', wing: 'back', leg: 'under', plate: 'top', lamp: 'head' }[t] || 'mid', sym: ['leg', 'wing'].includes(t) ? 1 : 0, ...o });
const make = (plan, seed, extra = [], o = {}) => {
  const d0 = { ...randomDNA(seed), bodyPlan: plan, ...o };
  d0.legDev = ['blob', 'floater', 'plantoid', 'crystal', 'serpent', 'fish'].includes(plan) ? 0 : Math.max(0.3, d0.legDev);
  return syncDevs({ ...d0, parts: [...partsFromDna(d0), ...extra] });
};
const G = (dna, o = {}) => withGenes({ dna, tempCenter: 15, tempWidth: 20, birthRate: 0.5, brainPotential: 0.2, cooperation: 0.2, symbiosis: 0, mutationRate: 0.5, meat: 0.1, toxin: 0, photo: 0, parasite: 0, builder: 0, ...o });
const diff = (a, b) => { let n = 0; a.pixels.forEach((row, y) => row.forEach((v, x) => { if (v !== b.pixels[y][x]) n++; })); return n; };

test('体型 その2 は 1から作る時には出ない・進化でだけ', () => {
  for (const p of PLANS14) assert.ok(NEW_PLANS.includes(p) && !BODY_PLANS.includes(p), p);
  for (let i = 0; i < 300; i++) assert.ok(BODY_PLANS.includes(randomDNA(`v14-${i}`).bodyPlan));
});

test('体型 その2：どのこまでも枠に入って1つの島・接地する（部位をつけても・泳ぐ・飛ぶこまも）', () => {
  const extras = [[], [P('neck')], [P('beak', { s: 0.9 })], [P('leg', { n: 3, s: 0.4 })], [P('wing', { s: 0.9 })], [P('horn')], [P('plate', { n: 3, s: 0.9 })], [P('lamp', { s: 0.9 })], [P('lamp', { at: 'tail' }), P('spike', { n: 3, at: 'top' })], [P('neck', { n: 2, s: 1 }), P('frill')]];
  for (const plan of PLANS14) for (let i = 0; i < 60; i++) {
    const d = make(plan, `v14-${plan}-${i}`, extras[i % extras.length], i % 5 === 0 ? { headShape: 'flat' } : {});
    assert.ok(MOTIONS.includes(motionOf(d)));
    for (const m of [null, 'swim', ...(['insect', 'bat'].includes(plan) ? ['flap'] : [])]) for (let f = 0; f < FRAMES; f++) {
      const r = inspect(drawCreature(d, f, m).pixels);
      assert.ok(r.ok, `${plan} ${i} ${m} こま${f} ${JSON.stringify(r)}`);
      if (!m && isGrounded(d)) assert.equal(r.feet, GROUND, `${plan} ${i} こま${f} 足もと`);
    }
  }
});

test('はねる子は はねるこま（どのこまも足は地面）・ちょうちょは 翼の大きな虫', () => {
  assert.equal(motionOf(make('hopper', 'h')), 'hop');
  const d = make('hopper', 'hop-f');
  const shots = [0, 1, 2, 3].map((f) => drawCreature(d, f));
  assert.ok(diff(shots[0], shots[2]) >= 6, 'けりだす こまは ちがう');
  const bug = make('insect', 'bf', [], { wingDev: 0 }), bf = make('insect', 'bf', [P('wing', { s: 0.9 })]);
  assert.ok(diff(drawCreature(bug, 0), drawCreature(bf, 0)) >= 20, 'ちょうちょ');
});

test('虫・けだま・コウモリは 脚がふえても こわく見えない（体型が描く脚だけ）・ヘビの脚は4本まで', () => {
  for (const plan of ['insect', 'fluff', 'bat', 'hopper', 'digger']) {
    const a = make(plan, `leg-${plan}`, [], {}), b = { ...a, parts: [...a.parts.filter((x) => x.t !== 'leg'), { t: 'leg', n: 4, s: Math.max(0.3, a.legDev), at: 'under', sym: 1 }] };
    assert.equal(diff(drawCreature(syncDevs(a), 0), drawCreature(syncDevs(b), 0)), 0, plan);
  }
  const s2 = make('serpent', 'centi', [P('leg', { n: 2, s: 0.5 })]), s8 = make('serpent', 'centi', [P('leg', { n: 4, s: 0.5 })]);
  assert.equal(diff(drawCreature(s2, 1), drawCreature(s8, 1)), 0, 'ヘビの脚は4本まで');
});

test('背中の板・光る器官・頭が2つは 絵で見える', () => {
  for (const plan of ['quad', 'theropod', 'insect']) assert.ok(diff(drawCreature(make(plan, `pl-${plan}`), 0), drawCreature(make(plan, `pl-${plan}`, [P('plate', { n: 2, s: 0.8 })]), 0)) >= 6, `${plan} の板`);
  for (const plan of ['fish', 'quad', 'blob']) assert.ok(diff(drawCreature(make(plan, `la-${plan}`), 0), drawCreature(make(plan, `la-${plan}`, [P('lamp', { s: 0.8 })]), 0)) >= 4, `${plan} の ちょうちん`);
  assert.ok(diff(drawCreature(make('insect', 'ff'), 0), drawCreature(make('insect', 'ff', [P('lamp', { at: 'tail', s: 0.8 })]), 0)) >= 4, 'ホタル');
  for (const plan of ['quad', 'serpent', 'theropod', 'biped']) {
    const one = make(plan, `hy-${plan}`, [P('neck', { s: 0.8 })]), two = make(plan, `hy-${plan}`, [P('neck', { n: 2, s: 0.8 })]);
    assert.ok(diff(drawCreature(one, 0), drawCreature(two, 0)) >= 6, `${plan} の頭2つ`);
    assert.equal(partTraits(two, 0.5).heads, 2);
  }
  assert.equal(partTraits(make('blob', 'hb', [P('neck', { n: 2 })]), 0.5).heads, 1, '首が描かれない体型は 頭も1つ');
});

test('はたらき：虫と コウモリは かるい・けだまは毛・もぐる子は まぎれる・はねる子は にげ足・板は守り・光る器官は さがす', () => {
  const W = [P('wing', { s: 0.8 })];
  assert.ok(traits(G(make('insect', 'fl', W))).buoyancy > traits(G(make('quad', 'fl', W))).buoyancy);
  assert.ok(traits(G(make('bat', 'fl', W))).buoyancy > traits(G(make('quad', 'fl', W))).buoyancy);
  assert.ok(traits(G(make('fluff', 'fur'))).fur >= 0.8);
  assert.ok(traits(G(make('digger', 'hide'))).burrow > 0 && partTraits(make('digger', 'hide'), 0.5).hide >= 0.3);
  const hop = make('hopper', 'sp'), hp = traits(G(hop)), qd = traits(G({ ...hop, bodyPlan: 'quad' }));
  assert.ok(hp.speed > qd.speed, `${hp.speed} ${qd.speed}`);
  assert.ok(traits(G(make('quad', 'df', [P('plate', { n: 3, s: 0.9 })]))).defense > traits(G(make('quad', 'df'))).defense);
  const hunter = traits(G(make('fish', 'lu', [P('lamp', { s: 0.9 })]), { meat: 0.8 })), grazer = traits(G(make('fish', 'lu'), { meat: 0.8 }));
  assert.ok(hunter.detect > grazer.detect, 'ちょうちんで えものを さそう');
});

test('体型 その2 は 体の条件がそろった時だけ（小さい体は虫・大きい体は恐竜の二足）', () => {
  const seen = (dna, o = {}) => { const out = new Set(); for (let i = 0; i < 2500; i++) out.add(mutateGenome(G(dna, o), `m${i}`).dna.bodyPlan); return out; };
  const small = seen(make('quad', 'sm', [], { bodyW: 0.1, bodyH: 0.2 })), big = seen(make('quad', 'bg', [], { bodyW: 0.9, bodyH: 0.9 }));
  assert.ok(small.has('insect') && !small.has('theropod'), [...small].join(','));
  assert.ok(big.has('theropod') && !big.has('insect'), [...big].join(','));
  assert.ok(seen(make('quad', 'cold'), { tempCenter: -10 }).has('fluff') && !seen(make('quad', 'warm'), { tempCenter: 20 }).has('fluff'));
});

test('板と光る器官は 変異では生えない（暑さ・暗さに合っていく時だけ）', () => {
  for (let i = 0; i < 3000; i++) for (const x of mutateParts([{ t: 'eye', n: 1, s: 0.5, at: 'head', sym: 0 }], `np${i}`, 2)) assert.ok(!['plate', 'lamp'].includes(x.t));
});

test('板と光る器官への変わり方：AIのことばとホログラムがあり、虫は おしりが光る', () => {
  for (const k of ['plates', 'lamp']) {
    assert.ok(ADAPT_KINDS.includes(k));
    for (const s of [...ADAPT_SAY[k], ADAPT_INFO[k]]) assert.ok(s && fontOK(s) && !/[0-9]/.test(s), s);
  }
  const bug = adaptGenome(G(make('insect', 'ad')), 'lamp');
  assert.ok(bug.dna.parts.some((x) => x.t === 'lamp' && x.at === 'tail'));
  const fishG = G(make('fish', 'ad2'));
  assert.ok(adaptRoom(fishG, 'lamp'));
  assert.ok(adaptGenome(fishG, 'lamp').dna.parts.some((x) => x.t === 'lamp' && x.at === 'head'));
});

test('名前：体型 その2 と 部位（カタカナの和名ふう）', () => {
  const nm = (dna) => nameText(rootName(G(dna), { r1: 100 }));
  assert.match(nm(make('insect', 'n1', [P('lamp', { at: 'tail' })])), /ホタル$/);
  assert.match(nm(make('insect', 'n2', [P('wing', { s: 0.9 })])), /チョウ$/);
  assert.match(nm(make('theropod', 'n3')), /キョウリュウ$/);
  assert.match(nm(make('hopper', 'n4', [], { headShape: 'flat' })), /ガエル$/);
  assert.match(nm(make('hopper', 'n5', [], { headShape: 'round', finDev: 0 })), /ウサギ$/);
  assert.match(nm(make('digger', 'n6')), /モグラ$/);
  assert.match(nm(make('bat', 'n7')), /コウモリ$/);
  assert.match(nm(make('fluff', 'n8')), /ケダマ$/);
  assert.match(nm(make('quad', 'n9', [P('plate', { n: 3, s: 0.9 })])), /ケンリュウ$/);
  assert.match(nm(make('serpent', 'n10', [P('neck', { n: 2, s: 0.8 })])), /フタクビ/);
});

test('年表：体型 その2 が分かれた時も その形で（フォントにある字だけ）', () => {
  for (const p of PLANS14) assert.ok(PLAN_TL[p] && fontOK(PLAN_TL[p]) && !/[0-9]/.test(PLAN_TL[p]), p);
});

test('長く進めると 体型 その2 があらわれる星がある（決めた系統ではなく運しだい）', () => {
  const found = new Set();
  for (let i = 0; i < 6; i++) {
    const s = createUniverse(`v14p-${i}`); for (let j = 0; j < 300; j++) act(s, 'gather'); step(s); act(s, 'form', ['rock', 'ice', 'mystic'][i % 3]); step(s);
    for (let j = 0; j < 750; j++) { step(s, 12); if (j % 50 === 0) for (const L of s.lineages) if (!L.extinct && PLANS14.includes(L.genome.dna.bodyPlan)) found.add(L.genome.dna.bodyPlan); }
  }
  assert.ok(found.size >= 2, `あらわれた ${[...found]}`);
});
