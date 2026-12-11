// ルール版13（12/10 しょーくん「ヘビでも鳥でもキリンでも架空生物でも なんでも」）：
//   新しい体型 ヘビ（serpent）・鳥（avian）・魚（fish）は進化でだけ出る／首（neck：高い木にとどく）・くちばし（beak：とげの草をついばむ）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RULE_VERSION } from '../src/sim/params.js';
import { drawCreature, randomDNA, inspect, FRAMES, NEW_PLANS, BODY_PLANS, ALL_PLANS, GROUND, isGrounded, motionOf, MOTIONS } from '../src/art/creature.js';
import { partsFromDna, syncDevs, partTraits } from '../src/sim/body.js';
import { traits, adaptGenome, adaptRoom, withGenes, reachOf, thornOk, ADAPT_KINDS } from '../src/sim/genome.js';
import { createUniverse, step, act } from '../src/sim/world.js';
import { ADAPT_SAY, PLAN_TL, fontOK } from '../src/view/assistant.js';
import { ADAPT_INFO } from '../src/view/creature-info.js';

test('ルール版は13より新しい', () => assert.ok(RULE_VERSION >= 13)); // 12/10 ルール版14

const P = (t, o = {}) => ({ t, n: 1, s: 0.7, at: { neck: 'front', beak: 'head', wing: 'back', leg: 'under' }[t] || 'mid', sym: ['leg', 'wing'].includes(t) ? 1 : 0, ...o });
const make = (plan, seed, extra = []) => {
  const d0 = { ...randomDNA(seed), bodyPlan: plan };
  d0.legDev = ['quad', 'biped', 'avian'].includes(plan) ? Math.max(0.3, d0.legDev) : 0;
  return syncDevs({ ...d0, parts: [...partsFromDna(d0), ...extra] });
};

test('新しい体型は 1から作る時には出ない（はじめの星はルール版12と同じ）', () => {
  assert.deepEqual(BODY_PLANS, ['biped', 'quad', 'blob', 'floater', 'plantoid', 'crystal']);
  for (let i = 0; i < 300; i++) assert.ok(BODY_PLANS.includes(randomDNA(i).bodyPlan));
  assert.deepEqual(ALL_PLANS, [...BODY_PLANS, ...NEW_PLANS]);
});

test('ヘビ・鳥・魚：どのこまでも枠に入って1つの島・接地する（首・くちばし・脚・翼・角をつけても）', () => {
  const extras = [[], [P('neck')], [P('beak', { s: 0.9 })], [P('leg', { n: 3, s: 0.4 })], [P('wing', { s: 0.9 })], [P('horn')], [P('neck', { s: 1 }), P('beak'), P('spike', { n: 3, at: 'top' })]];
  for (const plan of NEW_PLANS) for (let i = 0; i < 70; i++) {
    const d = make(plan, `v13-${plan}-${i}`, extras[i % extras.length]);
    assert.ok(MOTIONS.includes(motionOf(d)));
    for (const m of [null, 'swim', ...(plan === 'avian' ? ['flap'] : [])]) for (let f = 0; f < FRAMES; f++) {
      const r = inspect(drawCreature(d, f, m).pixels);
      assert.ok(r.ok, `${plan} ${i} ${m} こま${f} ${JSON.stringify(r)}`);
      if (!m && isGrounded(d)) assert.equal(r.feet, GROUND, `${plan} ${i} こま${f} 足もと`);
    }
  }
});

test('首とくちばしは 絵で見える（見えない体型では はたらかない）', () => {
  const diff = (a, b) => { let n = 0; a.pixels.forEach((row, y) => row.forEach((v, x) => { if (v !== b.pixels[y][x]) n++; })); return n; };
  for (const plan of ['quad', 'biped', 'avian', 'serpent']) {
    const a = make(plan, `neck-${plan}`), b = make(plan, `neck-${plan}`, [P('neck', { s: 0.9 })]);
    assert.ok(diff(drawCreature(a, 0), drawCreature(b, 0)) >= 6, `${plan} の首`);
    assert.ok(partTraits(b, 0.5).neck > 0.5);
  }
  for (const plan of ['blob', 'floater', 'plantoid', 'crystal', 'fish']) assert.equal(partTraits(make(plan, 'n', [P('neck')]), 0.5).neck, 0, `${plan} は首が描かれない`);
  for (const plan of ['quad', 'biped', 'avian', 'blob', 'fish']) {
    const a = make(plan, `beak-${plan}`), b = make(plan, `beak-${plan}`, [P('beak', { s: 0.9 })]);
    assert.ok(diff(drawCreature(a, 0), drawCreature(b, 0)) >= 3, `${plan} のくちばし`);
  }
  for (const plan of ['plantoid', 'crystal']) assert.equal(partTraits(make(plan, 'b', [P('beak')]), 0.5).beak, 0);
});

test('首が長いと高い木にとどく・くちばしは とげの草をついばめる（はたらき）', () => {
  const g = (dna) => withGenes({ dna, tempCenter: 15, tempWidth: 20, birthRate: 0.5, brainPotential: 0.2, cooperation: 0.2, symbiosis: 0, mutationRate: 0.5, meat: 0.1, toxin: 0, photo: 0, parasite: 0, builder: 0 });
  const plain = traits(g(make('quad', 'reach', []))), long = traits(g(make('quad', 'reach', [P('neck', { s: 1 })])));
  assert.ok(reachOf(long) > reachOf(plain) + 0.25 && long.neck > 0.5, `${reachOf(plain)} → ${reachOf(long)}`);
  const beaked = traits(g(make('biped', 'th', [P('beak', { s: 1 })]))), bare = traits(g(make('biped', 'th', [])));
  assert.ok(thornOk(beaked) > thornOk(bare) + 0.3);
  const snake = traits(g(make('serpent', 'hid'))), fishT = traits(g(make('fish', 'aq'))), bird = traits(g(make('avian', 'fl', [P('wing', { s: 0.8 })]))), quadW = traits(g(make('quad', 'fl', [P('wing', { s: 0.8 })])));
  assert.equal(snake.legs, 0); assert.ok(snake.aquatic >= 0.4); assert.ok(fishT.aquatic >= 0.7); assert.equal(fishT.legs, 0);
  assert.ok(bird.buoyancy > quadW.buoyancy, '鳥の体はかるい');
});

test('首とくちばしへの変わり方（ルール版11の しくみ）：AIのことばとホログラムがあり、絵が変わる', () => {
  for (const k of ['neck', 'beak']) {
    assert.ok(ADAPT_KINDS.includes(k));
    for (const s of [...ADAPT_SAY[k], ADAPT_INFO[k]]) { assert.ok(s && fontOK(s) && !/[0-9]/.test(s), s); }
  }
  const g0 = withGenes({ dna: make('quad', 'ad-neck'), tempCenter: 15, tempWidth: 20 });
  assert.ok(adaptRoom(g0, 'neck'));
  const g1 = adaptGenome(g0, 'neck');
  assert.ok(Math.max(0, ...g1.dna.parts.filter((x) => x.t === 'neck').map((x) => x.s)) > 0, '首が生える');
  assert.equal(g1.dna.seed, g0.dna.seed);
});

test('長く進めると 星ごとに ちがう新しい体があらわれる（決めた系統ではなく運しだい）', () => {
  const born = (seed, choice) => { const s = createUniverse(seed); for (let i = 0; i < 300; i++) act(s, 'gather'); step(s); act(s, 'form', choice); step(s); return s; };
  const found = new Set(), per = [];
  for (let i = 0; i < 4; i++) {
    const s = born(`v13p-${i}`, i % 2 ? 'ice' : 'rock'), seen = new Set();
    for (let j = 0; j < 750; j++) { step(s, 12); if (j % 50 === 0) for (const L of s.lineages) if (!L.extinct && NEW_PLANS.includes(L.genome.dna.bodyPlan)) seen.add(L.genome.dna.bodyPlan); }
    per.push([...seen].sort().join(',')); seen.forEach((x) => found.add(x));
  }
  assert.ok(found.size >= 2, `あらわれた新しい体 ${[...found]}`);
  assert.ok(new Set(per).size >= 2, `星ごとに ちがう ${per}`);
});

test('同じ seed・同じ操作なら同じ結果（ルール版13）', () => {
  const run = () => { const s = createUniverse('v13-same'); for (let i = 0; i < 300; i++) act(s, 'gather'); step(s); act(s, 'form', 'rock'); step(s); for (let j = 0; j < 300; j++) step(s, 12); return JSON.stringify(s.lineages.map((L) => [L.id, L.genome.dna.bodyPlan, L.pop])); };
  assert.equal(run(), run());
});

test('年表：新しい体型が分かれた時は その形で（フォントにある字だけ・数字なし）', () => {
  for (const p of NEW_PLANS) assert.ok(PLAN_TL[p] && fontOK(PLAN_TL[p]) && !/[0-9]/.test(PLAN_TL[p]), p);
});
