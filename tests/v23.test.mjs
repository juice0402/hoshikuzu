// ルール版23（12/15 しょーくん「押したごほうびは 星らしさの差」・Codex の助言 B2・art-irai#849）
//   しめった家が出なかったのを直す（町の湿り気は regionWet/1.6 で 0.625 までしか とどかなかった）・海の町は 空気の湿り気
//   繁栄のしるしの間は 同じ数でも建物が多い（大きな町）。町の早さ（しきい・出生）は そのまま
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RULE_VERSION, COEF } from '../src/sim/params.js';
import { townWet } from '../src/sim/world.js';
import { climOf } from '../src/sim/civ.js';

test('ルール版は23', () => assert.equal(RULE_VERSION, 23));

test('しめった陸の町は しめった家になれる・海の町は 空気の湿り気で', () => {
  const land = { id: 'r1', ocean: false, temperature: 15 }, sea = { id: 'r5', ocean: true, temperature: 15 };
  const wetD = { humidity: 0.95, geo: null }, dryD = { humidity: 0.1, geo: null };
  assert.ok(townWet({}, land, wetD) > COEF.climWet + 0.05);
  assert.equal(climOf(land, townWet({}, land, wetD)), 'wet');
  assert.equal(climOf(land, townWet({}, land, dryD)), 'dry');
  assert.equal(climOf(sea, townWet({}, sea, wetD)), 'wet');
  assert.equal(climOf(sea, townWet({}, sea, { humidity: 0.4 })), 'mild', '海の町は かわいた家にしない');
});

test('繁栄は 大きな町だけ（町のしきい・出生・育むは そのまま）', () => {
  assert.equal(COEF.prosperBuild, 0.25);
  assert.equal(COEF.prosperBirth, 0.3);
  assert.equal(COEF.prosperSeed, 0.35);
  assert.equal(COEF.nurturePlant, 0.03);
  assert.equal(COEF.nurtureLand, 0.3);
});
