// 12/10 泳ぐこま（見た目だけ・ルール版12のまま）：drawCreature(dna, f, 'swim')
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawCreature, randomDNA, inspect, FRAMES, MOTIONS } from '../src/art/creature.js';
import { partsFromDna } from '../src/sim/body.js';

test('泳ぐこまは どの体も枠に入って1つの島・こまで動く', () => {
  assert.ok(MOTIONS.includes('swim'));
  let moved = 0, n = 0;
  for (let i = 0; i < 300; i++) {
    const d0 = randomDNA(`swim-${i}`), d = i % 2 ? { ...d0, parts: partsFromDna(d0) } : d0;
    for (let f = 0; f < FRAMES; f++) { const r = inspect(drawCreature(d, f, 'swim').pixels); assert.ok(r.ok, `${i} こま${f} ${JSON.stringify(r)}`); }
    if (['plantoid', 'crystal'].includes(d.bodyPlan)) continue;
    n++;
    if (JSON.stringify(drawCreature(d, 1, 'swim').pixels) !== JSON.stringify(drawCreature(d, 0, 'swim').pixels)) moved++;
  }
  assert.ok(moved >= n * 0.8, `${moved}/${n}`);
});

test('泳ぐこまを使わない時の絵は前と同じ（motion なし＝いつもの動き）', () => {
  for (let i = 0; i < 60; i++) {
    const d = randomDNA(`same-${i}`);
    for (let f = 0; f < FRAMES; f++) assert.deepEqual(drawCreature(d, f).pixels, drawCreature(d, f, null).pixels);
  }
});
