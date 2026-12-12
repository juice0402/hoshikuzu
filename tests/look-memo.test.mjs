// 12/12 軽く：町の見た目をとっておく civLookOf（town.js）は、毎回作りなおした civLook と いつも同じ
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { grow, SCENES } from '../src/debug/scenes.js';
import { step } from '../src/sim/world.js';
import { civLook } from '../src/art/building-civ.js';
import { civLookOf } from '../src/view/land/town.js';

test('町の見た目：とっておいた物と作りなおした物が同じ（町の多い星を進めながら）', () => {
  let n = 0;
  for (const name of ['町（大きい）・朝', '発明の多い海の町', '菌で育つ町・夜', '町の多い氷の星']) {
    const sc = SCENES.find((x) => x.name === name), s = grow(sc.seed, sc.opts);
    for (let i = 0; i < 400; i++) {
      step(s, 1 + (i % 7 === 0 ? 30 : 0));
      for (const c of s.civs) { assert.deepEqual(civLookOf({ ...c }, s.tick, name), civLook({ ...c }, s.tick), `${name} ${c.id} tick ${s.tick}`); n++; }
    }
  }
  assert.ok(n > 1000, `くらべた数 ${n}`);
});
