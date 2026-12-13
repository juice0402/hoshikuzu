// 12/13 写す（シェア画像）の主役：この星でいちばん栄えた子の絵と名前（src/view/share.js の shareHero）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { shareHero, heroSprite, HERO_LABEL, HERO_GONE } from '../src/view/share.js';
import { grow } from '../src/debug/scenes.js';
import { view } from '../src/sim/world.js';
import { lineageName } from '../src/sim/naming.js';
import { traits } from '../src/sim/genome.js';
import { fontOK } from '../src/view/assistant.js';

test('主役：peak がいちばん大きい子・同じなら長く生きた子・まざった系統はのぞく・前の星からもどった系統は いまの数で', () => {
  const s = grow('land-rock-1', { gather: 300, form: 'rock', ticks: 12000 }), v = view(s), G = s.lineages[0].genome;
  const a = shareHero(s, v);
  assert.deepEqual(shareHero(s, view(s)), a, '同じ状態なら同じ子');
  const born = v.tick - v.planet.age, max = Math.max(...s.lineages.filter((L) => L.why !== 'merged' && L.born >= born).map((L) => L.peak));
  assert.equal(s.lineages.find((L) => L.id === a.id).peak, max);
  // 作った系統で：B と A は peak が同じ → 長く生きた B。M はまざって消えた。R は前の星から（peak は前の星の数）
  const vv = { tick: 1000, planet: { age: 800, rare: null }, civs: [], lineages: [{ id: 'R', name: 'モドリ', pop: 30, genome: G, dna: G.dna, traits: traits(G), pops: { r3: 30 } }] };
  const st = { lineages: [
    { id: 'A', born: 300, peak: 50, extinct: 900, genome: G, pops: {} },
    { id: 'B', born: 250, peak: 50, extinct: 950, genome: G, pops: {} },
    { id: 'M', born: 300, peak: 999, extinct: 800, why: 'merged', genome: G, pops: {} },
    { id: 'R', born: 100, peak: 5000, extinct: null, genome: G, pops: { r3: 30 } },
  ] };
  const h = shareHero(st, vv);
  assert.equal(h.id, 'B'); assert.equal(h.alive, false); assert.equal(h.line, HERO_GONE); assert.equal(h.name, lineageName(st.lineages[1]));
  vv.lineages[0].pop = 80;
  const r = shareHero(st, vv);
  assert.equal(r.id, 'R'); assert.equal(r.alive, true); assert.equal(r.name, 'モドリ', '生きている子は ホログラムと同じ名前');
});

test('主役：命がまだない星・星がない時は null（カードは前のまま）', () => {
  assert.equal(shareHero({ lineages: [] }, { tick: 10, planet: { age: 5 }, lineages: [], civs: [] }), null);
  assert.equal(shareHero(null, { tick: 10, planet: null, lineages: [] }), null);
  const s = grow('shot-b', { gather: 200, collectors: 3, form: 'rock', ticks: 40 });
  assert.equal(shareHero(s, view(s)), null);
});

test('主役の板の字：数字なし・フォントにある字だけ／絵は 32×32 の中・なめらかにしない', () => {
  for (const [seed, opts] of [['land-rock-0', { gather: 300, form: 'rock', ticks: 2000 }], ['v6i-1', { gather: 300, form: 'ice', ticks: 16000 }], ['rare-18', { gather: 300, form: 'rock', ticks: 3000 }]]) {
    const s = grow(seed, opts), h = shareHero(s, view(s));
    assert.ok(h, seed);
    for (const w of [HERO_LABEL, HERO_GONE, h.name, h.line]) {
      assert.ok(!/[0-9０-９]/.test(w), `${seed}：${w}`);
      assert.ok(fontOK(w), `フォントにある字だけ：${w}`);
    }
    const sp = heroSprite(h.dna);
    assert.ok(sp && sp.w >= 1 && sp.w <= 32 && sp.h >= 1 && sp.h <= 32 && Number.isInteger(sp.x0 + sp.y0));
  }
  const js = readFileSync(new URL('../src/view/share.js', import.meta.url), 'utf8'), win = readFileSync(new URL('../src/view/land/things.js', import.meta.url), 'utf8');
  assert.doesNotMatch(js, /\.filter\s*=|imageSmoothingEnabled\s*=\s*true/);
  assert.match(js, /drawCreature\(dna, 0, null, \{ look: true \}\)/, '窓と同じ描き方（#38）');
  for (const k of ['0.35 + 0.65 *', '>= 0.35 ? { leaf: r2(photo) }', '>= 0.35 ? { warn: r2(warn) }']) assert.ok(js.includes(k) && win.includes(k), `窓の lookDna と同じ：${k}`);
});
