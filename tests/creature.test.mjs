import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../src/core/rng.js';
import {
  randomDNA, mutate, drawCreature, inspect, motionOf, isGrounded,
  GROUND, FRAMES, BODY_PLANS, HEAD_SHAPES, MOTIONS,
} from '../src/art/creature.js';

// どのこまでも：島は1つ・枠で切れない・接地する体型は足もとが GROUND（浮かない・めりこまない）
function assertGood(d, tag) {
  for (let f = 0; f < FRAMES; f++) {
    const r = inspect(drawCreature(d, f).pixels);
    assert.ok(r.ok, `${tag} ${d.bodyPlan} こま${f} islands=${r.islands} clipped=${r.clipped}`);
    if (isGrounded(d)) {
      assert.ok(r.bottom >= GROUND, `${tag} ${d.bodyPlan} こま${f} が浮いている`);
      assert.equal(r.feet, GROUND, `${tag} ${d.bodyPlan} こま${f} の足もとが ${r.feet}`);
    }
  }
}

test('同じ seed なら同じ乱数・同じ姿（どのこまでも）', () => {
  const a = makeRng('x', 1), b = makeRng('x', 1);
  for (let i = 0; i < 20; i++) assert.equal(a.next(), b.next());
  for (const seed of [42, 7, 'abc']) {
    const d1 = randomDNA(seed), d2 = randomDNA(seed);
    assert.deepEqual(d1, d2);
    for (let f = 0; f < FRAMES; f++) assert.deepEqual(drawCreature(d1, f).pixels, drawCreature(d2, f).pixels);
  }
  const d = randomDNA(42);
  assert.deepEqual(drawCreature(d).pixels, drawCreature(d, 0).pixels, 'frame を省くとこま 0');
  assert.deepEqual(drawCreature(d, FRAMES + 1).pixels, drawCreature(d, 1).pixels, 'こまはくり返す');
});

test('600体×4こま：はみ出し・ばらばらの島がなく、接地する体型はどのこまでも接地する', () => {
  for (let i = 0; i < 600; i++) assertGood(randomDNA(i), `seed ${i}`);
});

test('極端な DNA（全部 0・全部 1）でも、6つの体型・4つの頭の形・多腕で破綻しない', () => {
  for (const bodyPlan of BODY_PLANS) for (const headShape of HEAD_SHAPES) for (const v of [0, 0.15, 1]) for (const armCount of [2, 4]) {
    const legged = bodyPlan === 'biped' || bodyPlan === 'quad';
    const d = {
      ...randomDNA(1), bodyPlan, headShape, armCount, eyeCount: 3, eyeDev: 1,
      bodyW: v, bodyH: v, headSize: v, armDev: v, legDev: legged ? v : 0,
      wingDev: v, tailDev: v, tentacleDev: v, finDev: v, hornDev: v,
    };
    assertGood(d, `${headShape} ${v} 腕${armCount}`);
  }
});

test('6つの体型が randomDNA から全部出る・新しい器官もそろう', () => {
  const seen = new Set(), shapes = new Set();
  let fin = 0, horn = 0, arms4 = 0;
  for (let i = 0; i < 600; i++) {
    const d = randomDNA(i);
    assert.equal(d.v, 1);
    seen.add(d.bodyPlan); shapes.add(d.headShape);
    if (d.finDev > 0) fin++;
    if (d.hornDev > 0) horn++;
    if (d.armCount === 4) { arms4++; assert.ok(d.armDev > 0.6, `seed ${i} は腕が弱いのに4本`); }
    if (!['biped', 'quad'].includes(d.bodyPlan)) assert.equal(d.legDev, 0);
  }
  assert.deepEqual([...seen].sort(), [...BODY_PLANS].sort());
  assert.deepEqual([...shapes].sort(), [...HEAD_SHAPES].sort());
  assert.ok(fin > 0 && horn > 0 && arms4 > 0);
});

test('motionOf はどの体型にも答え、動きはこまで見て分かる', () => {
  const want = { biped: 'walk', quad: 'walk', blob: 'crawl', floater: 'float', plantoid: 'sway', crystal: 'pulse' };
  for (const p of BODY_PLANS) {
    assert.equal(motionOf({ bodyPlan: p }), want[p]);
    assert.ok(MOTIONS.includes(motionOf({ bodyPlan: p })));
  }
  assert.ok(MOTIONS.includes(motionOf({ bodyPlan: 'unknown' })));
  // 体型ごとに、こま 1 はこま 0 と違う絵（止まっていない）
  for (const p of BODY_PLANS) {
    let moved = 0, n = 0;
    for (let i = 0; n < 20; i++) {
      const d = randomDNA(i);
      if (d.bodyPlan !== p) continue;
      n++;
      if (JSON.stringify(drawCreature(d, 0).pixels) !== JSON.stringify(drawCreature(d, 1).pixels)) moved++;
    }
    assert.ok(moved >= 18, `${p} は ${moved}/20 体しか動かない`);
  }
});

test('結晶はまたたいても形はそのまま（芯の色だけ変わる）', () => {
  for (let i = 0, n = 0; n < 20; i++) {
    const d = randomDNA(i);
    if (d.bodyPlan !== 'crystal') continue;
    n++;
    const shape = (f) => drawCreature(d, f).pixels.map((row) => row.map((v) => (v ? 1 : 0)).join('')).join('/');
    for (let f = 1; f < FRAMES; f++) assert.equal(shape(f), shape(0), `seed ${i} こま${f}`);
  }
});

test('inspect は枠で切れた絵・ばらばらの島を見つける', () => {
  const blank = () => Array.from({ length: 32 }, () => new Array(32).fill(0));
  const a = blank(); a[10][0] = 3; a[10][1] = 1;
  assert.equal(inspect(a).clipped, true);
  assert.equal(inspect(a).ok, false);
  const b = blank(); b[5][5] = 3; b[20][20] = 3;
  assert.equal(inspect(b).islands, 2);
  assert.equal(inspect(b).ok, false);
});

test('頭の形・角・ヒレ・多腕で、色だけでなく形（シルエット）が変わる', () => {
  const mask = (d) => drawCreature(d).pixels.map((row) => row.map((v) => (v ? 1 : 0)).join('')).join('/');
  for (const bodyPlan of BODY_PLANS) {
    const legged = bodyPlan === 'biped' || bodyPlan === 'quad';
    const base = { ...randomDNA(7), bodyPlan, headSize: 0.7, legDev: legged ? 0.6 : 0, finDev: 0, hornDev: 0, armDev: 0.8, armCount: 2, headShape: 'round' };
    const masks = new Set(HEAD_SHAPES.map((headShape) => mask({ ...base, headShape })));
    assert.equal(masks.size, HEAD_SHAPES.length, `${bodyPlan} の頭の形が見分けられない`);
    for (const [k, v] of [['hornDev', 0.8], ['finDev', 0.8], ['armCount', 4]]) {
      assert.notEqual(mask({ ...base, [k]: v }), mask(base), `${bodyPlan} の ${k} が形に出ない`);
    }
  }
});

test('古い DNA（新しいキーがない）も描ける・子に新しいキーがつく', () => {
  const old = { ...randomDNA(3) };
  delete old.finDev; delete old.hornDev; delete old.headShape; delete old.armCount;
  assertGood(old, '古い DNA');
  const c = mutate(old, 'a');
  assert.ok(HEAD_SHAPES.includes(c.headShape));
  assert.ok([2, 4].includes(c.armCount));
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

test('子孫も4こまとも破綻しない（10世代）', () => {
  for (let i = 0; i < 60; i++) {
    let c = randomDNA(i);
    for (let gen = 1; gen <= 10; gen++) { c = mutate(c, gen); assertGood(c, `seed ${i} 世代 ${gen}`); }
  }
});
