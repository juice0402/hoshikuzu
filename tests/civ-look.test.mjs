// 文明の見た目（見た目だけ）：発明の部品・菌で育つ建物・地下の町の入り口・深い海の町
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inspectPixels } from '../src/art/raster.js';
import { makeCulture, randomBuilding, drawBuilding, MATERIALS } from '../src/art/building.js';
import { civLook, civAdd, C_ROLE } from '../src/art/building-civ.js';
import { drawUnder, drawDeep, UNDER_KINDS, DEEP_KINDS } from '../src/art/building-under.js';

const FNS = ['shelter', 'warmth', 'cool', 'food', 'grow', 'water', 'move', 'carry', 'fly', 'dive', 'light', 'talk', 'compute', 'heal', 'defend', 'store', 'clean', 'sense', 'smelt', 'glassmake'];
const civ = (o) => ({ id: 'C1', material: 'stone', habitat: 'land', techLevel: 3, energy: 'fire', born: 0, state: 'alive', home: 'r1', techs: [], ...o });
const tech = (fn, lv, mat = 'wood', en = 'fire') => ({ fn, lv, mat, en, how: 'shape', sig: `${fn}:${mat}:${en}:${lv}` });
const town = (c, tick, cuSeed, i, opts) => { const look = civLook(c, tick), cu = makeCulture(cuSeed, { material: c.material, habitat: c.habitat, tech: Math.min(6, c.techLevel) }); return drawBuilding(randomBuilding(cu, `w${i}`, opts), cu, civAdd(look, `w${i}`)); };
const count = (px, v) => px.flat().filter((x) => x === v).length;

test('文明の見た目：同じ町・同じ発明なら同じ絵／町のデータは書きかえない', () => {
  const c = civ({ techLevel: 6, techs: FNS.map((f, i) => tech(f, 1 + (i % 6))) }), before = JSON.stringify(c);
  for (let i = 0; i < 4; i++) assert.deepEqual(town(c, 5000, 'same', i), town(c, 5000, 'same', i));
  const cu = makeCulture('u', { material: 'stone', habitat: 'burrow', tech: 5 }), look = civLook(c, 0);
  for (const k of UNDER_KINDS) assert.deepEqual(drawUnder(cu, look, k, 'w1'), drawUnder(cu, look, k, 'w1'));
  for (const k of DEEP_KINDS) assert.deepEqual(drawDeep(cu, look, k, 'w1'), drawDeep(cu, look, k, 'w1'));
  assert.equal(JSON.stringify(c), before);
});

test('文明の見た目：どの組み合わせでも 64×64 の枠からはみ出さない', () => {
  let n = 0;
  for (const material of MATERIALS) for (let lv = 0; lv <= 8; lv += 2) for (let s = 0; s < 4; s++) {
    const fns = FNS.filter((f, j) => (j + s + lv) % 3 === 0), c = civ({ material, techLevel: lv, energy: ['fire', 'electric', 'sun', 'bio'][s], techs: fns.map((f) => tech(f, Math.max(1, lv), s % 2 ? 'metal' : 'wood')) });
    for (let i = 0; i < 3; i++) {
      const { pixels } = town(c, s * 3000, `${material}-${lv}-${s}`, i);
      assert.equal(pixels.length, 64); assert.equal(inspectPixels(pixels).edge, 0, `${material} lv${lv} s${s} w${i}`); n++;
    }
    const cu = makeCulture(`${material}-${lv}`, { material, habitat: 'burrow', tech: Math.min(6, lv) }), look = civLook({ ...c, habitat: 'burrow', home: 'r7' }, 0);
    for (const k of UNDER_KINDS) assert.equal(inspectPixels(drawUnder(cu, look, k, `k${s}`).pixels).edge, 0, `地下 ${material} ${k}`);
    for (const k of DEEP_KINDS) assert.equal(inspectPixels(drawDeep(cu, look, k, `k${s}`).pixels).edge, 0, `深い海 ${material} ${k}`);
  }
  assert.equal(n, 300);
});

test('文明の見た目：発明で部品が変わる・菌の町は年月で育つ（光る点がふえる）', () => {
  const base = civ({ techLevel: 5 }), diff = (a, b) => a.pixels.flat().filter((v, j) => v !== b.pixels.flat()[j]).length;
  const none = town({ ...base, techs: [] }, 0, 'k', 0, { fn: 'home', foundation: 'ground' });
  const many = town({ ...base, techs: ['move', 'talk', 'defend', 'grow', 'light'].map((f) => tech(f, 5)) }, 0, 'k', 0, { fn: 'home', foundation: 'ground' });
  assert.ok(diff(none, many) > 30, '発明のある町は部品が足される');
  const parts = many.pixels.flat().filter((v) => v >= C_ROLE.PART && v <= C_ROLE.GLASS).length;
  assert.ok(parts > 10, '部品の色が使われる');
  // 同じ町でも建物ごとに部品の組み合わせがちがう
  const c = { ...base, techs: FNS.map((f) => tech(f, 5)) }, sigs = new Set([0, 1, 2, 3, 4, 5].map((i) => JSON.stringify(town(c, 0, 'k', i, { fn: 'home', foundation: 'ground' }).pixels)));
  assert.equal(sigs.size, 6);
  const fung = civ({ material: 'fungus', energy: 'bio', techLevel: 3, techs: [tech('grow', 3, 'fungus', 'bio')] });
  const young = town(fung, 0, 'f', 0, { fn: 'home', foundation: 'ground' }), old = town(fung, 12000, 'f', 0, { fn: 'home', foundation: 'ground' });
  assert.ok(count(old.pixels, C_ROLE.SPORE) > count(young.pixels, C_ROLE.SPORE), '育つと胞子の光がふえる');
  assert.ok(old.fx.spores.length > young.fx.spores.length, '胞子の出る所もふえる');
});

test('文明の見た目：深い海の町は海面より下にドームと明かり・泡の出る所がある', () => {
  const cu = makeCulture('deep', { material: 'shell', habitat: 'water', tech: 6 }), look = civLook(civ({ habitat: 'water', home: 'r7', techs: [tech('dive', 4)] }), 0);
  assert.ok(look.deep);
  for (const k of DEEP_KINDS) {
    const img = drawDeep(cu, look, k, 'w0'), under = img.pixels.slice(img.fx.wl + 1).flat();
    assert.ok(under.includes(C_ROLE.DEEP) && under.includes(C_ROLE.GLASS), k);
    assert.ok(img.fx.bubbles.length > 0 && img.fx.glows.length > 0, k);
  }
});
