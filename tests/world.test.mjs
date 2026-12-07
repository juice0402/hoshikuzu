import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeGrid, rect, finish, inspectPixels } from '../src/art/raster.js';
import { P_SIZE, PLANT_FORMS, randomPlant, drawPlant } from '../src/art/plant.js';
import { B_SIZE, MATERIALS, FOUNDATIONS, FUNCTIONS, B_ROLE, makeCulture, randomBuilding, drawBuilding } from '../src/art/building.js';

const ENVS = [
  {}, { hue: 30 }, { hue: 200, water: 0.9 }, { temp: -1, alien: 0.8 }, { light: 0.1, alien: 0.6 }, { hue: 300, light: 0.9, temp: 0.8 },
];

test('検査の道具：島・透過の穴・はみ出しを見つける', () => {
  const g = makeGrid(16);
  rect(g, 2, 2, 9, 9, 3); rect(g, 4, 4, 7, 7, 0); // 4×4 の穴（輪郭がついても 2×2 の穴が残る）
  let r = inspectPixels(finish(g));
  assert.equal(r.islands, 1); assert.equal(r.holes, 1); assert.equal(r.ok, false);
  rect(g, 4, 4, 7, 7, 3); rect(g, 13, 13, 13, 13, 3); // 穴をうめて、離れた点を足す
  r = inspectPixels(finish(g));
  assert.equal(r.holes, 0); assert.equal(r.islands, 2); assert.equal(r.ok, false);
  const e = makeGrid(16); rect(e, 0, 5, 4, 8, 3);
  assert.ok(inspectPixels(finish(e)).edge > 0, 'はしで切れた形は edge で分かる');
});

test('植物：同じ seed なら同じ DNA・同じ絵', () => {
  for (const env of ENVS) {
    const a = randomPlant('p7', env), b = randomPlant('p7', env);
    assert.deepEqual(a, b);
    for (const f of [0, 1]) assert.deepEqual(drawPlant(a, f), drawPlant(b, f));
  }
});

test('植物400本：すべての形が出る・破綻なし・根元が y=15 に接地', () => {
  const seen = new Set();
  for (let i = 0; i < 400; i++) {
    const d = randomPlant(i, ENVS[i % ENVS.length]);
    seen.add(d.form);
    for (const f of [0, 1]) {
      const { pixels, palette } = drawPlant(d, f);
      assert.equal(pixels.length, P_SIZE); assert.equal(pixels[0].length, P_SIZE);
      const r = inspectPixels(pixels);
      const tag = `seed ${i} ${d.form} frame ${f}`;
      assert.ok(r.ok, `${tag} islands=${r.islands} holes=${r.holes}`);
      assert.equal(r.edge, 0, `${tag} はみ出し`);
      assert.equal(r.bottom, P_SIZE - 1, `${tag} 接地していない`);
      for (const row of pixels) for (const v of row) if (v) assert.ok(palette[v], `${tag} 色のない役わり ${v}`);
    }
  }
  for (const form of PLANT_FORMS) assert.ok(seen.has(form), `${form} が出ない`);
});

test('植物：ゆれは先だけ（結晶・きのこはゆれない）・惑星の色に寄る・環境で形が変わる', () => {
  let moved = 0;
  for (let i = 0; i < 60; i++) {
    for (const form of PLANT_FORMS) {
      const d = randomPlant(`s${i}`, { form });
      const a = drawPlant(d, 0).pixels, b = drawPlant(d, 1).pixels;
      if (form === 'crystal' || form === 'mushroom') assert.deepEqual(a, b, `${form} がゆれた`);
      else {
        assert.deepEqual(a.slice(14), b.slice(14), `${form} seed s${i} の根元が動いた`);
        if (JSON.stringify(a) !== JSON.stringify(b)) moved++;
      }
    }
  }
  assert.ok(moved > 250, `ゆれる形がゆれていない（${moved}）`);
  for (let i = 0; i < 100; i++) {
    const d = randomPlant(i, { hue: 200 });
    const diff = Math.min(Math.abs(d.hue - 200), 360 - Math.abs(d.hue - 200));
    assert.ok(diff <= 28, `seed ${i} の色 ${d.hue} が惑星の色からはなれている`);
  }
  const count = (env, form) => Array.from({ length: 300 }, (_, i) => randomPlant(i, env).form).filter((f) => f === form).length;
  assert.ok(count({ water: 1 }, 'kelp') > count({ water: 0 }, 'kelp') * 3, '水の多い星で水草がふえない');
  assert.ok(count({ temp: -1, alien: 1 }, 'crystal') > count({ temp: 1, alien: 0 }, 'crystal') * 2, '寒い・ふしぎな星で結晶草がふえない');
});

test('建物：同じ seed なら同じ文明・同じ DNA・同じ絵', () => {
  const a = makeCulture('c1'), b = makeCulture('c1');
  assert.deepEqual(a, b);
  for (let k = 0; k < 8; k++) {
    const d1 = randomBuilding(a, k), d2 = randomBuilding(b, k);
    assert.deepEqual(d1, d2);
    assert.deepEqual(drawBuilding(d1, a), drawBuilding(d2, b));
  }
  assert.equal(makeCulture('m', { material: 'shell' }).material, 'shell');
  assert.equal(makeCulture('m', { floatTech: false }).floatTech, false);
  assert.equal(makeCulture('m', { hands: false }).hands, false);
});

test('50の文明×8棟＝400棟：破綻なし・地上は y=63 に接地・浮遊は浮く技術のある文明だけ・同じ文明はそろう', () => {
  const seenF = new Set(), seenFn = new Set(), seenM = new Set();
  for (let i = 0; i < 50; i++) {
    const cu = makeCulture(i);
    seenM.add(cu.material);
    let pal0;
    for (let k = 0; k < 8; k++) {
      const d = randomBuilding(cu, k);
      const fn = d.functionTags[0];
      seenF.add(d.foundation); seenFn.add(fn);
      const { pixels, palette } = drawBuilding(d, cu);
      assert.equal(pixels.length, B_SIZE); assert.equal(pixels[0].length, B_SIZE);
      const r = inspectPixels(pixels);
      const tag = `文明 ${i}(${cu.material}) 棟 ${k} ${fn}/${d.foundation}`;
      assert.ok(r.ok, `${tag} islands=${r.islands} holes=${r.holes}`);
      assert.equal(r.edge, 0, `${tag} はみ出し`);
      if (d.foundation !== 'floating') assert.equal(r.bottom, B_SIZE - 1, `${tag} 接地していない`);
      else assert.ok(cu.floatTech, `${tag} 浮く技術がないのに浮いている`);
      for (const row of pixels) for (const v of row) if (v) assert.ok(palette[v], `${tag} 色のない役わり ${v}`);
      // 同じ文明：素材・色・窓・屋根の形がそろう
      assert.equal(d.material, cu.material);
      assert.equal(d.cultureSeed, cu.seed);
      pal0 ??= palette;
      assert.deepEqual(palette, pal0, `${tag} の色が文明とちがう`);
      if (fn !== 'shrine' && fn !== 'power') assert.equal(d.roof, cu.roofStyle);
      if (fn !== 'store') assert.equal(d.opening.window, cu.windowShape);
    }
  }
  for (const f of FOUNDATIONS) assert.ok(seenF.has(f), `土台 ${f} が出ない`);
  for (const f of FUNCTIONS) assert.ok(seenFn.has(f), `役目 ${f} が出ない`);
  for (const m of MATERIALS) assert.ok(seenM.has(m), `素材 ${m} が出ない`);
});

test('浮く技術のない空の文明は浮遊の建物を作らない', () => {
  for (let i = 0; i < 20; i++) {
    const cu = makeCulture(`sky${i}`, { habitat: 'sky', floatTech: false });
    for (let k = 0; k < 8; k++) {
      assert.notEqual(randomBuilding(cu, k).foundation, 'floating');
      assert.notEqual(randomBuilding(cu, k, { foundation: 'floating' }).foundation, 'floating');
    }
    const t = makeCulture(`sky${i}`, { habitat: 'sky', floatTech: true });
    const d = randomBuilding(t, 0, { foundation: 'floating' });
    assert.equal(d.foundation, 'floating');
    assert.ok(inspectPixels(drawBuilding(d, t).pixels).ok);
  }
});

test('すべての素材×役目×土台で破綻なし', () => {
  for (const material of MATERIALS)
    for (const fn of FUNCTIONS)
      for (const foundation of FOUNDATIONS)
        for (const hands of [true, false]) {
          const cu = makeCulture(`${material}-${hands}`, { material, hands, floatTech: true });
          const d = randomBuilding(cu, `${fn}-${foundation}`, { fn, foundation });
          const r = inspectPixels(drawBuilding(d, cu).pixels);
          const tag = `${material}/${fn}/${foundation}/hands=${hands}`;
          assert.ok(r.ok && r.edge === 0, `${tag} islands=${r.islands} holes=${r.holes} edge=${r.edge}`);
          if (foundation !== 'floating') assert.equal(r.bottom, B_SIZE - 1, `${tag} 接地していない`);
        }
});

test('手の退化した文明の住まいは、入口が低くて広い', () => {
  // いちばん下の行にある戸（DARK）の幅と、まん中の列の高さをくらべる
  const doorOf = (pixels) => {
    const row = pixels[B_SIZE - 2], xs = [];
    row.forEach((v, x) => { if (v === B_ROLE.DARK) xs.push(x); });
    const cx = xs[Math.floor(xs.length / 2)];
    let h = 0;
    while (pixels[B_SIZE - 2 - h]?.[cx] === B_ROLE.DARK) h++;
    return { w: xs.length, h };
  };
  for (let i = 0; i < 20; i++) {
    const a = makeCulture(`h${i}`, { hands: true }), b = makeCulture(`h${i}`, { hands: false });
    const da = doorOf(drawBuilding(randomBuilding(a, 0, { fn: 'home', foundation: 'ground' }), a).pixels);
    const db = doorOf(drawBuilding(randomBuilding(b, 0, { fn: 'home', foundation: 'ground' }), b).pixels);
    assert.ok(db.w > da.w, `文明 h${i} 広くない ${da.w}→${db.w}`);
    assert.ok(db.h < da.h, `文明 h${i} 低くない ${da.h}→${db.h}`);
    assert.equal(randomBuilding(b, 0).opening.lowWide, true);
  }
});
