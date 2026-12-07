import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../src/core/rng.js';
import { randomDNA, mutate, drawCreature, inspect, GROUND } from '../src/art/creature.js';

test('同じ seed なら同じ乱数・同じ姿', () => {
  const a = makeRng('x', 1), b = makeRng('x', 1);
  for (let i = 0; i < 20; i++) assert.equal(a.next(), b.next());
  const d1 = randomDNA(42), d2 = randomDNA(42);
  assert.deepEqual(d1, d2);
  assert.deepEqual(drawCreature(d1).pixels, drawCreature(d2).pixels);
});

test('400体：はみ出し・ばらばらの島がなく、歩く体型は接地する', () => {
  for (let i = 0; i < 400; i++) {
    const d = randomDNA(i);
    const r = inspect(drawCreature(d).pixels);
    assert.ok(r.ok, `seed ${i} ${d.bodyPlan} islands=${r.islands}`);
    if (d.bodyPlan !== 'floater') assert.ok(r.bottom >= GROUND, `seed ${i} ${d.bodyPlan} が浮いている`);
  }
});

test('親から子・孫へ：変わるキーは少なく、祖先の面影が残る', () => {
  for (let i = 0; i < 50; i++) {
    const p = randomDNA(i);
    let c = p;
    for (let gen = 1; gen <= 3; gen++) {
      c = mutate(c, gen);
      assert.equal(c.parentIds.length, 1);
      const r = inspect(drawCreature(c).pixels);
      assert.ok(r.ok, `seed ${i} 世代 ${gen}`);
    }
    const changed = Object.keys(p).filter((k) => !['seed', 'parentIds'].includes(k) && p[k] !== mutate(p, 'a')[k]);
    assert.ok(changed.length <= 4, `seed ${i} の子で ${changed.length} こ変わった`);
  }
});
