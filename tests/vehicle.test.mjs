import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawVehicle, V_W, V_H, V_WATER, VEHICLE_KINDS, VEHICLE_MATERIALS, VEHICLE_ENERGIES } from '../src/art/vehicle.js';
import { inspectPixels } from '../src/art/raster.js';

const diff = (a, b) => { let d = 0; for (let y = 0; y < V_H; y++) for (let x = 0; x < V_W; x++) if (a[y][x] !== b[y][x]) d++; return d; };

test('乗り物の絵：種類×素材×エネルギー×4こま、大きさ・1つのかたまり・穴なし・はみ出しなし・いちばん下の行が地面', () => {
  for (const kind of VEHICLE_KINDS) for (const material of VEHICLE_MATERIALS) for (const energy of VEHICLE_ENERGIES) for (let f = 0; f < 4; f++) {
    const { pixels, palette } = drawVehicle(kind, `t-${material}`, { material, energy, hue: 200 }, f), id = `${kind} ${material} ${energy} ${f}`;
    assert.equal(pixels.length, V_H, id);
    assert.ok(pixels.every((row) => row.length === V_W), id);
    const r = inspectPixels(pixels);
    assert.ok(r.filled > 40, `${id} filled`);
    assert.equal(r.islands, 1, `${id} islands`);
    assert.equal(r.holes, 0, `${id} holes`);
    assert.equal(r.edge, 0, `${id} edge`);
    assert.equal(r.bottom, V_H - 1, `${id} bottom`);
    for (const row of pixels) for (const v of row) if (v) assert.ok(palette[v], `${id} color ${v}`);
  }
});

test('乗り物の絵は同じ引数なら同じ・seed で形が変わる', () => {
  for (const kind of VEHICLE_KINDS) for (const material of VEHICLE_MATERIALS) {
    const o = { material, energy: VEHICLE_ENERGIES[material.length % 8], hue: 90 };
    assert.deepEqual(drawVehicle(kind, 's1', o, 2), drawVehicle(kind, 's1', { ...o }, 2), `${kind} ${material}`);
  }
  for (const kind of VEHICLE_KINDS) {
    const seen = new Set();
    for (let s = 0; s < 8; s++) seen.add(JSON.stringify(drawVehicle(kind, `v${s}`, { material: 'wood', energy: 'fire', hue: 30 }, 0).pixels));
    assert.ok(seen.size >= 2, kind);
  }
});

test('エネルギーがちがうと、同じ種類・素材でも絵がはっきりちがう', () => {
  for (const kind of VEHICLE_KINDS) for (const material of ['wood', 'metal', 'fungus', 'crystal']) {
    const imgs = VEHICLE_ENERGIES.map((energy) => drawVehicle(kind, 'e', { material, energy, hue: 40 }, 0).pixels);
    for (let i = 0; i < imgs.length; i++) for (let j = i + 1; j < imgs.length; j++) {
      const d = diff(imgs[i], imgs[j]);
      assert.ok(d >= 8, `${kind} ${material} ${VEHICLE_ENERGIES[i]}/${VEHICLE_ENERGIES[j]} ${d}`);
    }
  }
});

test('4こまで少し動く（どのエネルギーでも）・こまで大きくずれない', () => {
  for (const kind of VEHICLE_KINDS) for (const energy of VEHICLE_ENERGIES) {
    const fr = [0, 1, 2, 3].map((f) => drawVehicle(kind, 'm', { material: 'stone', energy, hue: 300 }, f).pixels);
    assert.ok(fr.some((p) => diff(p, fr[0]) > 0), `${kind} ${energy} moves`);
    const box = fr.map((p) => inspectPixels(p));
    for (const q of ['left', 'right', 'top']) assert.ok(Math.max(...box.map((b) => b[q])) - Math.min(...box.map((b) => b[q])) <= 2, `${kind} ${energy} ${q}`);
  }
});

test('舟は下4行が水の中、潜水艇は塔だけ水の上', () => {
  for (const material of VEHICLE_MATERIALS) {
    const boat = drawVehicle('boat', 'w', { material, energy: 'sun', hue: 10 }).pixels, sub = drawVehicle('sub', 'w', { material, energy: 'electric', hue: 10 }).pixels;
    assert.ok(boat[V_WATER.boat + 1].filter(Boolean).length >= 8, material);
    assert.ok(sub.slice(0, V_WATER.sub).some((row) => row.some(Boolean)), material);
    assert.ok(sub[V_WATER.sub + 2].filter(Boolean).length >= 12, material);
  }
});
