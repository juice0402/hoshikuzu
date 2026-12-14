// ルール版19（12/14 しょーくん「生命の多様性」の①）：体のつり合い（脚・首・胴の長さ・手足の太さ・胴のかたち・頭の高さ）と 星ごとの顔ぶれのくせ
//   つり合いは見た目だけ（しくみの働き・見た目が合っていく は前と同じ）・ないときは前と同じ絵・前のセーブの系統は前の見た目のまま
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createUniverse, act, step, canAct, CHOICES } from '../src/sim/world.js';
import { RULE_VERSION, COEF } from '../src/sim/params.js';
import { traits, adaptRoom, ADAPT_KINDS, withParts } from '../src/sim/genome.js';
import { lifeBias, shapeChild } from '../src/sim/shape.js';
import { randomDNA, drawCreature, inspect, plainDna, SHAPE_KEYS, ALL_PLANS, FRAMES, GROUND, isGrounded } from '../src/art/creature.js';
import { makeRng } from '../src/core/rng.js';

test('ルール版は19 から（② は v20.test.mjs）', () => assert.ok(RULE_VERSION >= 19));

const dnas = ALL_PLANS.flatMap((p) => [0, 1, 2].map((k) => withParts({ ...randomDNA(`v19-${p}-${k}`), bodyPlan: p })));
const pix = (d, f = 0, m = null, o = null) => JSON.stringify(drawCreature(d, f, m, o).pixels);

test('つり合いがない・まん中（0.5）の DNA は 前と同じ絵（どの体型・こま・動きでも）', () => {
  for (const d of dnas) {
    const mid = { ...d, ...Object.fromEntries(SHAPE_KEYS.map((k) => [k, 0.5])) };
    for (let f = 0; f < FRAMES; f++) for (const m of [null, 'swim', 'flap', 'hop']) assert.equal(pix(mid, f, m, { look: true }), pix(d, f, m, { look: true }), `${d.bodyPlan} こま${f} ${m}`);
    assert.equal(plainDna(mid).legK, undefined);
    assert.equal(plainDna(d), d, 'つり合いのない DNA はそのまま返す');
  }
});

test('つり合いは絵に出る（四足：脚・首・胴の長さ・太さ・頭の高さ）', () => {
  const q = withParts({ ...randomDNA('v19-quad'), bodyPlan: 'quad', legDev: 0.5, neckDev: 0, tailDev: 0.5 });
  for (const k of SHAPE_KEYS) assert.notEqual(pix({ ...q, [k]: 0 }), pix({ ...q, [k]: 1 }), k);
});

test('はしの値（0・1）でも 絵はこわれない（島は1つ・枠で切れない・足もとは地面）', () => {
  const r = makeRng('v19-ex');
  for (const d0 of dnas) for (let v = 0; v < 4; v++) {
    const d = { ...d0, ...Object.fromEntries(SHAPE_KEYS.map((k) => [k, v < 2 ? v : r.chance(0.5) ? 0 : 1])) };
    for (let f = 0; f < FRAMES; f++) {
      const ok0 = inspect(drawCreature(d0, f).pixels), x = inspect(drawCreature(d, f).pixels);
      if (!ok0.ok) continue; // もとからの絵の くせは ここでは見ない
      assert.ok(x.ok, `${d.bodyPlan} こま${f} islands=${x.islands} clipped=${x.clipped}`);
      if (isGrounded(d)) assert.equal(x.feet, GROUND, `${d.bodyPlan} こま${f} 足もと`);
    }
  }
});

test('つり合いは しくみの働きに入らない（traits・見た目が合っていく余地は同じ）', () => {
  for (const d of dnas.slice(0, 18)) {
    const g = { dna: d, tempCenter: 15, tempWidth: 20, birthRate: 0.1, brainPotential: 0.2, cooperation: 0.2, symbiosis: 0.2, mutationRate: 0.05, respiration: 'oxygen', meat: 0.2, toxin: 0, photo: 0, parasite: 0.2, builder: 0.1, decomp: 0 };
    const h = { ...g, dna: { ...d, ...Object.fromEntries(SHAPE_KEYS.map((k, i) => [k, i % 2 ? 0 : 1])) } };
    assert.deepEqual(traits(h), traits(g));
    for (const kind of ADAPT_KINDS) assert.equal(adaptRoom(h, kind), adaptRoom(g, kind), `${d.bodyPlan} ${kind}`);
  }
});

test('星のくせ：同じ星なら同じ・星がちがえば たいてい ちがう・はっきりした向きは2〜3こ', () => {
  assert.deepEqual(lifeBias('a:ミリカ'), lifeBias('a:ミリカ'));
  let diff = 0;
  for (let i = 0; i < 20; i++) {
    const b = lifeBias(`s${i}:ホシ`), strong = SHAPE_KEYS.filter((k) => Math.abs(b[k] - 0.5) >= COEF.shape.strong[0] - 1e-9);
    assert.ok(strong.length >= 2 && strong.length <= 3, `${i} ${strong}`);
    for (const k of SHAPE_KEYS) assert.ok(b[k] >= 0 && b[k] <= 1);
    if (JSON.stringify(b) !== JSON.stringify(lifeBias(`s${i + 1}:ホシ`))) diff++;
  }
  assert.ok(diff >= 18);
});

test('子は 親から 星のくせへ少しずつよる（何代かで くせのそば）・まれに跳ぶ・0〜1 の中', () => {
  const bias = lifeBias('v19:ノノ'), S = { ...COEF.shape, jump: 0 };
  let d = shapeChild({ bodyPlan: 'quad' }, { root: true, bias, r: makeRng('v19-root'), S });
  for (const k of SHAPE_KEYS) assert.ok(Math.abs(d[k] - bias[k]) <= S.start + 0.01, `はじめの命 ${k}`);
  d = { ...d, ...Object.fromEntries(SHAPE_KEYS.map((k) => [k, 1 - bias[k]])) }; // くせと反対から
  const far = (x) => SHAPE_KEYS.reduce((a, k) => a + Math.abs(x[k] - bias[k]), 0), f0 = far(d);
  for (let i = 0; i < 40; i++) d = shapeChild(d, { bias, r: makeRng('v19-gen', i), S });
  assert.ok(far(d) < f0 * 0.5, `${far(d)} < ${f0}`);
  for (const k of SHAPE_KEYS) assert.ok(d[k] >= 0 && d[k] <= 1);
  const a = shapeChild({ legK: 0.2 }, { bias, r: makeRng('v19-same') }), b = shapeChild({ legK: 0.2 }, { bias, r: makeRng('v19-same') });
  assert.deepEqual(a, b, '同じ乱数なら同じ');
});

const born = (seed) => {
  const s = createUniverse(seed), r = makeRng('bal-born', seed);
  while (!canAct(s, 'pick')) { act(s, 'gather'); step(s); }
  for (let j = 0; j < 60; j++) act(s, 'gather');
  step(s); act(s, 'pick', r.pick(CHOICES)); step(s); act(s, 'pick', r.pick(CHOICES)); step(s);
  return s;
};
test('星の上で：新しい系統は つり合いをもつ・前のセーブの系統（つり合いなし）は そのまま', () => {
  const s = born('v19-world');
  for (let i = 0; i < 2500 && s.lineages.length < 6; i++) step(s);
  assert.ok(s.lineages.length >= 2, '系統ができる');
  for (const L of s.lineages) for (const k of SHAPE_KEYS) assert.equal(typeof L.genome.dna[k], 'number', `${L.id} ${k}`);
  const old = s.lineages.find((L) => !L.extinct) || s.lineages[0];
  for (const k of SHAPE_KEYS) delete old.genome.dna[k]; // 前のセーブの系統のふり
  for (let i = 0; i < 200; i++) step(s);
  for (const k of SHAPE_KEYS) assert.equal(old.genome.dna[k], undefined, '前の系統の見た目は変えない');
});
