// 最初の「集める」（12/14 しょーくん「長すぎる」：150 → 60 回）。60 回でえらんでも 150 集めた時と同じ星
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createUniverse, act, step, canAct } from '../src/sim/world.js';
import { COEF } from '../src/sim/params.js';

function picked(seed, dust) {
  const s = createUniverse(seed);
  for (let i = 0; i < dust; i++) act(s, 'gather');
  step(s);
  act(s, 'pick', 'rock'); act(s, 'pick', 'ice'); step(s);
  return s;
}

test('60 回集めると材料をえらべる（59 回ではまだ）', () => {
  assert.equal(COEF.formAt, 60);
  const s = createUniverse('g-60');
  for (let i = 0; i < 59; i++) act(s, 'gather');
  step(s);
  assert.ok(!canAct(s, 'pick'));
  act(s, 'gather'); step(s);
  assert.ok(canAct(s, 'pick'));
});

test('60 回でえらんだ星は 150 回でえらんだ星と同じ（重さのおまけ）', () => {
  for (const seed of ['g-a', 'g-b', 'g-c']) {
    const a = picked(seed, 60).planet, b = picked(seed, 150).planet;
    assert.ok(a && b);
    assert.deepEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)), seed);
  }
});

test('150 より多く集めた分は前と同じに重くなる', () => {
  const a = picked('g-a', 150).planet, b = picked('g-a', 400).planet;
  assert.ok(b.mass > a.mass);
});
