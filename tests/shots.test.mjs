// 12/15 App Store のスクショの場面（src/debug/shots.js・【ios】ios-kobo #78）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SHOTS, shotScene } from '../src/debug/shots.js';
import { colonyOf } from '../src/sim/world.js';

test('名前は【ios】と決めた6つ・知らない名前は null', () => {
  assert.deepEqual(Object.keys(SHOTS), ['dust', 'born', 'life', 'holo', 'town', 'photo']);
  assert.equal(shotScene('nope'), null);
  assert.equal(shotScene('toString'), null);
  assert.equal(SHOTS.dust.mode, 'space');
  assert.equal(SHOTS.born.mode, 'space');
  for (const k of ['life', 'holo', 'town', 'photo']) assert.equal(SHOTS[k].mode, 'window', k);
  assert.ok(SHOTS.holo.holo && SHOTS.photo.card && SHOTS.dust.taps > 0);
});

test('ネタバレなし：町の場面は窓の地域に町（空ではない・海の底ではない）・かくし実績のできごとがない', () => {
  const hidden = new Set(['float', 'nora', 'avert', 'reborn', 'collapse', 'crisis']);
  for (const k of ['life', 'town']) {
    const { s } = shotScene(k);
    const col = colonyOf(s.planet);
    assert.ok(!col.under, `${k} は海の底ではない`);
    assert.notEqual(s.planet.rare, 'floatRocks');
    assert.ok(!(s.cycle > 0), `${k} は生まれ変わりの前`);
    const bad = [...(s.history || []), ...(s.milestones || [])].filter((e) => hidden.has(e.type) || (e.type === 'rediscover' && e.tags?.old != null));
    assert.deepEqual(bad.map((e) => e.type), [], k);
    if (k === 'town') assert.ok(s.civs.some((c) => c.state === 'alive' && c.home === col.region && c.habitat !== 'sky' && !c.floatTech), '窓に町');
  }
});

test('main.js：navigator.webdriver の時だけ・#shot=・hashchange・スクショの場面は晴れ', () => {
  const src = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.match(src, /if \(navigator\.webdriver === true\) \{ addEventListener\('hashchange', shotFromHash\); shotFromHash\(\); \}/);
  assert.match(src, /\^#shot=\(\[a-z\]\+\)\$/);
  assert.match(src, /fx: shotMode \? SHOT_FX : pressed/);
});
