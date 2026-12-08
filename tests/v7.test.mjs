// ルール版7：放置のまとめでも、刻みごとに関係と合いかたを計算しなおす・「ずっと〜」の判定を刻みごとに
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createUniverse, act, step, runFor } from '../src/sim/world.js';
import { traits } from '../src/sim/genome.js';
import { relations } from '../src/sim/ecology.js';
import { COEF, REGIONS } from '../src/sim/params.js';
import { updateCivs } from '../src/sim/civ.js';

function born(seed, choice = 'rock', ticks = 0) {
  const s = createUniverse(seed);
  for (let i = 0; i < 300; i++) act(s, 'gather');
  step(s); act(s, 'form', choice); step(s);
  if (ticks) runFor(s, ticks);
  return s;
}

test('関係の計算しなおし：体どうしの相性を使いまわしても、はじめから計算した時と同じ', () => {
  const s = born('v7-pairs', 'rock', 4000);
  const alive = s.lineages.filter((L) => !L.extinct);
  assert.ok(alive.length > 3, '命がいる');
  const tr = new Map(alive.map((L) => [L.id, traits(L.genome)])), ids = REGIONS.map((g) => g.id);
  const a = relations(alive, tr, ids, s.eco.host);
  const half = alive.map((L) => ({ id: L.id, genome: L.genome, pops: Object.fromEntries(Object.entries(L.pops).map(([k, v]) => [k, v * 0.5])) }));
  const b1 = relations(half, tr, ids, a.host, a.pairs), b2 = relations(half, tr, ids, a.host);
  assert.deepEqual(b1.kill, b2.kill);
  assert.deepEqual(b1.crowd, b2.crowd);
  assert.deepEqual(b1.prey, b2.prey);
});

test('通常の進み方は前と同じ：1 tick ずつの時は、刻みのいちばん少ない数＝その時の数', () => {
  const A = born('v7-exact', 'ice', 3000), B = structuredClone(A);
  COEF.relRefresh = false; runFor(A, 600); COEF.relRefresh = true; runFor(B, 600);
  assert.equal(JSON.stringify(A.lineages), JSON.stringify(B.lineages));
  assert.equal(A.planet.temperature, B.planet.temperature);
});

test('町の芽：まとめて進めた刻みのなかで一度でも数が足りなければ、芽は育たない', () => {
  const s = born('v7-civ', 'rock', 200), L = s.lineages.find((x) => !x.extinct);
  const t = { ...traits(L.genome), sapience: 1, manipulation: 1 }, big = COEF.civPopulation * 3;
  const ctx = (lo) => ({ alive: [L], traits: new Map([[L.id, t]]), total: new Map([[L.id, big]]), lo: new Map([[L.id, lo]]), hi: new Map([[L.id, big]]), hunted: {} });
  s.civs = []; s.civProgress = {};
  updateCivs(s, { gravity: 1 }, ctx(big), 12);
  assert.equal(s.civProgress[L.id], 12, '数がずっと足りていれば、芽は進む');
  updateCivs(s, { gravity: 1 }, ctx(COEF.civPopulation * 0.5), 12);
  assert.equal(s.civProgress[L.id], undefined, '刻みのなかで足りない時があれば、はじめから');
});
