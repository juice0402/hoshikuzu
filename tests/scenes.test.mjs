// 12/13 その2：デバッグの場面（src/debug/scenes.js）で、名前の物が いまのしくみでも窓に出るか（しくみが変わって seed が合わなくなったら落ちる）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SCENES, grow } from '../src/debug/scenes.js';
import { view } from '../src/sim/world.js';
import { landModel } from '../src/view/land/model.js';

const at = (name) => {
  const sc = SCENES.find((s) => s.name === name);
  assert.ok(sc, name);
  const u = grow(sc.seed, sc.opts);
  // 窓に出る町（land/town.js の buildingSlots と同じ えらび方：生きている大きな町から3つ）
  const shown = u.civs.filter((c) => c.state === 'alive').sort((a, b) => b.buildings - a.buildings || (a.id < b.id ? -1 : 1)).slice(0, 3);
  return { sc, u, v: view(u), shown };
};

test('場面：町のない星の命（町なし・命はいる）', () => {
  const { u, v } = at('町のない星の命・夕方');
  assert.equal(u.civs.length, 0);
  assert.ok(v.lineages.length >= 5);
});

test('場面：町と分解のキノコ（町がある・枯れた物の多い所）', () => {
  const { sc, v, shown } = at('町と分解のキノコ');
  assert.ok(shown.length >= 1);
  assert.ok(landModel(v, sc.seed).ground.fungi);
});

test('場面：地下の町の入り口（地下の町が窓に出る）', () => {
  const { shown } = at('地下の町の入り口・夕方');
  assert.ok(shown.some((c) => c.habitat === 'burrow'));
});

test('場面：発明の町（石）（石の町が窓に出る・発明が進んでいる）', () => {
  const { shown } = at('発明の町（石）・昼');
  assert.ok(shown.some((c) => c.material === 'stone' && c.techLevel >= 3 && c.buildings >= 2));
});

test('場面：乗り物の夜（窓に出る町に 動かす・運ぶ・飛ぶ・もぐる の発明）', () => {
  const { u } = at('乗り物の夜');
  const last = u.civs.filter((c) => c.state === 'alive').slice(-3); // land/things.js の vehiclesOf と同じ
  assert.ok(last.some((c) => (c.techs || []).some((x) => ['move', 'carry', 'fly', 'dive'].includes(x.fn))));
});
