import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planetLook, lookMaps, rollRare, tintHue, RARE, MW, MH } from '../src/view/look.js';
import { landModel } from '../src/view/land/model.js';
import { buildLand } from '../src/view/land/terrain.js';
import { shareFacts } from '../src/view/share.js';
import { drawGiant, G_SIZE } from '../src/art/giant.js';
import { inspectPixels } from '../src/art/raster.js';
import { grow } from '../src/debug/scenes.js';
import { view } from '../src/sim/world.js';

const base = (o = {}) => ({ choice: 'rock', accent: null, spices: [], moons: [], hue: 0, ...o });
const latOf = (i) => Math.abs((Math.floor(i / MW) + 0.5) / MH - 0.5) * 2;

test('見た目は同じ星なら同じ（色・地図・めったに出ない地形・窓の場所）', () => {
  const a = planetLook(base(), 'look-a:ナナ'), b = planetLook(base({ hue: 3 }), 'look-b:ナナ'), a2 = planetLook(base(), 'look-a:ナナ');
  assert.deepEqual(JSON.stringify(a.colors), JSON.stringify(a2.colors));
  assert.equal(a.rare, a2.rare); assert.equal(a.spot, a2.spot);
  assert.notEqual(a.colors.grass, b.colors.grass);
  assert.equal(lookMaps('look-a:ナナ'), lookMaps('look-a:ナナ'));
});

test('景色の地図5枚：0〜1にそろい、窓の場所は温帯・めったに出ない地形の場所は陸に近い', () => {
  for (let k = 0; k < 6; k++) {
    const m = lookMaps(`map-${k}:ア`);
    for (const name of ['cont', 'ero', 'temp', 'hum', 'weird']) {
      const v = m[name];
      assert.equal(v.length, MW * MH);
      assert.ok(Math.min(...v) >= 0 && Math.max(...v) <= 1, name);
    }
    assert.ok(latOf(m.spot) > 0.15 && latOf(m.spot) < 0.62);
    assert.ok(latOf(m.rareSpot) > 0.12 && latOf(m.rareSpot) < 0.68);
    assert.ok(m.elev[m.rareSpot] >= m.elevS[Math.floor(0.45 * (MW * MH - 1))]);
  }
});

test('色の組み合わせは毎回ガラッと変わる（草の色相が6つの向きぜんぶに出る）', () => {
  const seen = new Set();
  for (let k = 0; k < 120; k++) seen.add(Math.floor(planetLook(base(), `hue-${k}:イ`).colors.grass / 60));
  assert.equal(seen.size, 6);
});

test('めったに出ない地形：何もしないと およそ10星に1つ・スパイスで少し出やすく', () => {
  let none = 0, spiced = 0;
  const sp = base({ choice: 'mystic', spices: ['impact', 'impact', 'comet', 'comet', 'comet', 'volcano', 'volcano'], moons: ['rock', 'rock'] });
  const N = 1500;
  for (let k = 0; k < N; k++) { if (rollRare(`rare-t-${k}:ウ`, base())) none++; if (rollRare(`rare-t-${k}:ウ`, sp)) spiced++; }
  assert.ok(none / N > 0.06 && none / N < 0.15, `base ${none / N}`);
  assert.ok(spiced > none * 1.4, `spiced ${spiced} base ${none}`);
  assert.ok(spiced / N < 0.26);
});

test('色相を回しても、見た目の明るさはほぼ同じ', () => {
  const lum = (c) => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
  for (const c of [[90, 120, 200], [230, 150, 90], [40, 40, 60]]) for (const h of [0, 120, 240]) {
    const o = tintHue(c, h, 0.8);
    assert.ok(Math.abs(lum(o) - lum(c)) < 14, `${c}→${o}`);
  }
});

test('めったに出ない地形4つが地上に出る（地形・物・シェアのことば）', () => {
  const cases = [['rare-29', 'mystic', 'crystalForest'], ['rare-114', 'rock', 'mushroomValley'], ['rare-330', 'rock', 'floatRocks'], ['rare-18', 'rock', 'glowLake']];
  for (const [seed, form, kind] of cases) {
    const v = view(grow(seed, { gather: 300, form, ticks: 300 })), m = landModel(v, seed);
    assert.equal(m.rare, kind, seed);
    const g = buildLand(m, 200, 120);
    assert.ok(g.mask.length === 200 * 120);
    if (kind === 'mushroomValley') assert.equal(m.terrain.style, 'valley');
    if (kind === 'crystalForest') assert.equal(m.ground.crystals, 1);
    if (kind === 'floatRocks') assert.equal(m.terrain.islandStyle, 'rock');
    if (kind === 'glowLake') assert.ok(m.water.glow === 1 && m.water.cover >= 0.34);
    assert.ok(shareFacts(v, seed).includes(RARE[kind]), kind);
  }
});

test('大きな物の絵（巨大キノコ・結晶の木）は1つのかたまりで、枠からはみ出さない', () => {
  const cols = { glowH: 180, glow: [120, 255, 230], cap: 330, pale: [230, 220, 210] };
  for (const kind of ['mushroom', 'crystal']) for (let k = 0; k < 12; k++) {
    const img = drawGiant(kind, `t${k}`, cols), r = inspectPixels(img.pixels);
    assert.equal(img.pixels.length, G_SIZE);
    assert.equal(r.islands, 1, `${kind} ${k} islands`);
  }
});
