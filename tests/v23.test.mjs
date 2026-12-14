// ルール版23（12/15 しょーくん「押したごほうびは 星らしさの差」・Codex の助言 B2・art-irai#849）
//   しめった家が出なかったのを直す（town の湿り気は regionWet/1.6 で 0.625 までしか とどかなかった）・育むの草と陸へ・繁栄の町の出生を約1.2倍
//   町の早さ（町のしきい prosperSeed）は足さない
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RULE_VERSION, COEF } from '../src/sim/params.js';
import { townWet } from '../src/sim/world.js';
import { climOf } from '../src/sim/civ.js';

test('ルール版は23', () => assert.equal(RULE_VERSION, 23));

test('しめった陸の町は しめった家になれる（海の町は気温だけ）', () => {
  const land = { id: 'r1', ocean: false, temperature: 15 }, sea = { id: 'r5', ocean: true, temperature: 15 };
  const wetD = { humidity: 0.95, geo: null }, dryD = { humidity: 0.1, geo: null };
  assert.ok(townWet({}, land, wetD) > COEF.climWet + 0.05);
  assert.equal(climOf(land, townWet({}, land, wetD)), 'wet');
  assert.equal(climOf(land, townWet({}, land, dryD)), 'dry');
  assert.equal(townWet({}, sea, wetD), 0.5);
  assert.equal(climOf(sea, townWet({}, sea, wetD)), 'mild');
});

test('育む・繁栄は 約1.2倍・町のしきいは そのまま', () => {
  assert.equal(COEF.nurturePlant, 0.035);
  assert.equal(COEF.nurtureLand, 0.35);
  assert.equal(COEF.prosperBirth, 0.35);
  assert.equal(COEF.prosperSeed, 0.35);
});
