// ルール版15（12/10 しょーくん「町を長持ちに」）：町が弱っても1季節は待つ（civFade）・うつるのは ほかの地域が多いのが civMoveHold つづいた時だけ・
// 生きている町は civFoundMax まで（新しい町は待つ）・家族がうけついだ町は AI が言わない。くらべた数は docs/LONGRUN.md
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createUniverse, act, step, checkInvariants } from '../src/sim/world.js';
import { COEF, RULE_VERSION } from '../src/sim/params.js';
import { changeLine } from '../src/view/assistant.js';

const born = (seed, choice = 'rock') => { const s = createUniverse(seed); for (let i = 0; i < 300; i++) act(s, 'gather'); step(s); act(s, 'form', choice); step(s); return s; };
const civStar = (() => {
  for (const seed of ['v11a', 'v11b', 'v11c', 'v11d', 'v11e', 'v11f']) {
    const s = born(seed, 'ice');
    for (let i = 0; i < 3000 && !s.civs.some((c) => c.state === 'alive'); i++) step(s, 12);
    if (s.civs.some((c) => c.state === 'alive')) return s;
  }
  throw new Error('町のある星が見つからない');
})();
const town = (s) => { const c = s.civs.find((x) => x.state === 'alive'); return { c, L: s.lineages.find((x) => x.id === c.lineageId) }; };

test('ルール版は15より上（15の町の長持ちは16でもつづく）', () => assert.ok(RULE_VERSION >= 15));

test('町が弱っても1季節（civFade）は そのまま。こえたら 行く先（村・うつる・もぐる・遺跡）', () => {
  assert.ok(COEF.civFade >= 240, '冬ひとつぶん待つ');
  const s = structuredClone(civStar), { c, L } = town(s);
  const low = () => { for (const k of Object.keys(L.pops)) L.pops[k] = 0; L.pops[c.home] = 20; L.extinct = null; }; // 町がしぼむくらい少ない（ほかの地域にもいない）
  c.low = 0;
  for (let i = 0; i < COEF.civFade - 5; i++) { low(); step(s); }
  assert.equal(c.state, 'alive'); assert.equal(c.dormant ?? null, null, 'まだ村にならない');
  assert.ok(!s.events.some((e) => ['dormant', 'ruin', 'dig', 'migrate'].includes(e.type) && e.target === c.id && e.t > civStar.tick), 'まだ何も起きない');
  for (let i = 0; i < 20; i++) { low(); step(s); }
  assert.ok(s.events.some((e) => ['dormant', 'ruin', 'dig', 'migrate'].includes(e.type) && e.target === c.id && e.t > civStar.tick), '1季節こえたら行く先が決まる');
  assert.deepEqual(checkInvariants(s), []);
});

test('ほかの地域が多くなっても、civMoveHold つづくまでは うつらない（渡る命の季節の行き来で 町が行ったり来たりしない）', () => {
  assert.ok(COEF.civMoveHold >= 300, '季節ひとつより長い');
  const s = structuredClone(civStar), { c, L } = town(s), home = c.home;
  const other = s.planet.regions.find((g) => g.id !== home && !g.ocean) || s.planet.regions.find((g) => g.id !== home);
  const away = () => { L.pops[home] = 60; L.pops[other.id] = 400; L.extinct = null; };
  for (let i = 0; i < 300; i++) { away(); step(s); }
  assert.equal(c.home, home, '冬のあいだだけ多いくらいでは うつらない');
  for (let i = 0; i < 20; i++) { L.pops[home] = 400; L.pops[other.id] = 60; step(s); } // もどってきた：待ちは はじめから
  assert.equal(c.moveAt ?? null, null);
  for (let i = 0; i < COEF.civMoveHold + 10; i++) { away(); step(s); }
  assert.equal(c.home, other.id, 'ずっと多ければ うつる');
  assert.ok(s.events.some((e) => e.type === 'migrate' && e.target === c.id));
});

test('生きている町が civFoundMax より多い時は、新しい町は作られない（芽は待つ）', () => {
  assert.equal(COEF.civFoundMax, 10);
  const run = (max) => {
    const s = structuredClone(civStar), old = COEF.civFoundMax; COEF.civFoundMax = max;
    let most = 0;
    try { for (let i = 0; i < 1500; i++) { step(s, 4); most = Math.max(most, s.civs.filter((c) => c.state === 'alive').length); } } finally { COEF.civFoundMax = old; }
    return { s, most, made: s.nextCiv - civStar.nextCiv };
  };
  const free = run(Infinity);
  assert.ok(free.made > 0, `ためしの星で 新しい町ができる（${free.made}）`);
  const cap = run(1);
  assert.ok(cap.most <= 1, `生きている町 ${cap.most}`);
  assert.ok(cap.made < free.made, `新しい町は作られにくい（${cap.made} < ${free.made}・前の町がなくなった時だけ）`); // 12/13 ルール版17：ためしの星の町が とちゅうで遺跡になることがある
});

test('家族（子・親・きょうだい）が町をうけついだ時は、AI は言わない。ほかの種族の時は言う', () => {
  const v = { lineages: [{ id: 'L9', name: 'ミドリテナガケモノ' }] };
  assert.equal(changeLine({ type: 'inherit', target: 'C1', tags: { from: 'L1', to: 'L9', kin: true, watch: true } }, v), null);
  assert.ok(changeLine({ type: 'inherit', target: 'C1', tags: { from: 'L1', to: 'L9', kin: false, watch: true } }, v));
  // しくみ：子がうけつぐと kin
  const s = structuredClone(civStar), { c, L } = town(s);
  const kid = s.lineages.find((x) => !x.extinct && x !== L);
  kid.parentId = L.id; kid.pops[c.home] = 5000; L.extinct = s.tick; // 町の地域に いちばん多い子
  step(s);
  const ev = s.events.find((e) => e.type === 'inherit' && e.target === c.id);
  assert.ok(ev, 'うけついだ'); assert.equal(ev.tags.to, kid.id); assert.equal(ev.tags.kin, true, '子がうけついだ＝家族');
});
