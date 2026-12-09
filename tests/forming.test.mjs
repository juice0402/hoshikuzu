// 生まれかけの星と4つのスパイス（ルール版3）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createUniverse, act, step, runFor, replay, checkInvariants, view, canAct, catchUp, SPICES } from '../src/sim/world.js';
import { COEF, RULE_VERSION } from '../src/sim/params.js';

// 星屑を集めて、材料を2つえらんだところ（生まれかけのはじめ）
function forming(seed, a = 'rock', b = 'ice', dust = 300) {
  const s = createUniverse(seed);
  for (let i = 0; i < dust; i++) act(s, 'gather');
  step(s);
  act(s, 'pick', a); act(s, 'pick', b); step(s);
  return s;
}
// 順に押して、できあがるまで進める
function spiced(seed, seq) {
  const s = forming(seed);
  for (const k of seq) { assert.ok(act(s, k), k); step(s); step(s); }
  runFor(s, COEF.formTicks);
  return s;
}

test('材料のあとは生まれかけ：formTicks のあいだ命はなく、できあがると命の時間になる', () => {
  assert.ok(RULE_VERSION >= 9); // ルール版10 でも生まれかけは同じ
  const s = forming('f1');
  const v = view(s);
  assert.equal(v.phase, 'forming');
  assert.ok(v.planet.forming >= 0 && v.planet.forming < 0.05);
  assert.ok(v.planet.temperature > 150, '生まれかけはどろどろに熱い');
  assert.equal(v.planet.liquidCover, 0);
  assert.ok(!canAct(s, 'warm') && !canAct(s, 'rain'), 'ほかの操作はまだ');
  for (const k of SPICES) assert.ok(canAct(s, k), k);
  runFor(s, COEF.formTicks - 5);
  assert.equal(view(s).phase, 'forming');
  assert.equal(view(s).lineages.length, 0);
  runFor(s, 10);
  const w = view(s);
  assert.notEqual(w.phase, 'forming');
  assert.equal(w.planet.forming, null);
  assert.ok(w.planet.liquidCover > 0.1, '冷えて海ができる');
  for (const k of SPICES) assert.ok(!canAct(s, k), `${k} はできあがったら押せない`);
  runFor(s, 600);
  assert.ok(view(s).lineages.length > 0, 'できあがったあとに命が生まれる');
});

test('同じスパイスでも順番で星が変わる', () => {
  const cv = spiced('o1', ['comet', 'volcano']), vc = spiced('o1', ['volcano', 'comet']);
  assert.ok(cv.planet.steam > 0 && !vc.planet.steam, '彗星→火山：湯気で雲の多い星');
  const sea = (s) => s.planet.regions.find((g) => g.ocean).nutrient;
  assert.ok(sea(vc) > sea(cv), '火山→彗星：あたたかい海（栄養）');
  const ci = spiced('o2', ['comet', 'impact']), ic = spiced('o2', ['impact', 'comet']);
  assert.ok(ci.planet.water < ic.planet.water, '彗星→衝突：海の一部が飛ばされる');
  assert.deepEqual(ci.planet.moons, ['ice']);
  assert.deepEqual(ic.planet.moons, ['rock']);
  const it = spiced('o3', ['impact', 'tilt']), ti = spiced('o3', ['tilt']);
  assert.ok(it.planet.tilt - (spiced('o3', ['impact']).planet.tilt) > ti.planet.tilt - spiced('o3', []).planet.tilt, '衝突のあとは大きくかたむく');
  assert.notEqual(JSON.stringify(view(cv).planet), JSON.stringify(view(vc).planet));
});

test('上限：月は3つ・傾きは80度まで。押せない時は星屑もへらない', () => {
  const s = forming('c1', 'rock', 'rock', 2000);
  for (let i = 0; i < 8; i++) { act(s, 'impact'); act(s, 'tilt'); step(s); }
  assert.equal(s.planet.moons.length, 3);
  assert.ok(s.planet.tilt <= 80);
  const before = s.stardust;
  assert.ok(!act(s, 'impact'));
  step(s);
  assert.ok(s.stardust >= before);
  assert.deepEqual(checkInvariants(s), []);
});

test('スパイスも操作の記録から同じ世界にもどる・歴史には最初の1回だけ', () => {
  const s = forming('r1');
  for (const k of ['comet', 'comet', 'impact', 'volcano', 'tilt']) { act(s, k); step(s); }
  runFor(s, 900);
  const again = replay('r1', s.log, s.tick);
  assert.equal(JSON.stringify(again.planet), JSON.stringify(s.planet));
  assert.equal(JSON.stringify(again.lineages), JSON.stringify(s.lineages));
  const kinds = s.history.map((e) => e.type);
  assert.equal(kinds.filter((k) => k === 'comet').length, 1);
  for (const k of ['impact', 'volcano', 'tilt']) assert.ok(kinds.includes(k), k);
});

test('大きく傾けた星でも、長い留守のまとめで死にすぎない・数がこわれない', () => {
  const mk = () => { const s = forming('t1', 'rock', 'ice', 2000); for (let i = 0; i < 7; i++) { act(s, 'tilt'); step(s); } runFor(s, 2500); return s; };
  const exact = mk(), coarse = mk();
  assert.ok(exact.planet.tilt >= 70);
  for (let left = 15000; left > 0;) left -= runFor(exact, left);
  catchUp(coarse, 15000 * 1000, 1000);
  assert.deepEqual(checkInvariants(coarse), []);
  const alive = (s) => s.lineages.filter((L) => !L.extinct).length;
  assert.ok(alive(exact) > 0 || alive(coarse) === 0, '1 tick ずつで命が残るなら、まとめても残りやすい');
  // ルール版4：光合成する系統が空気を変える（命と気温がたがいに効く）ので、まとめても「ありうる世界」の幅が広い。かたよりはない（seed で上にも下にもずれる）
  assert.ok(Math.abs(coarse.planet.temperature - exact.planet.temperature) < 22);
});

test('前のルールの星（生まれかけなし・傾きなし）は前と同じに動く', () => {
  const s = createUniverse('old');
  for (let i = 0; i < 160; i++) act(s, 'gather');
  step(s); act(s, 'form', 'rock'); step(s);
  assert.equal(s.planet.formStart, undefined);
  assert.equal(view(s).planet.forming, null);
  assert.ok(canAct(s, 'warm') || s.stardust < COEF.costs.warm);
  for (const k of SPICES) assert.ok(!canAct(s, k));
});
