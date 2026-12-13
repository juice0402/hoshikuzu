// 12/13 写す（シェア画像）の主役：この星でいちばん栄えた子の絵と名前（src/view/share.js の shareHero）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { shareHero, heroSprite, cropTop, HERO_LABEL, HERO_GONE } from '../src/view/share.js';
import { lookDna } from '../src/view/look-dna.js';
import { grow } from '../src/debug/scenes.js';
import { view } from '../src/sim/world.js';
import { lineageName } from '../src/sim/naming.js';
import { traits } from '../src/sim/genome.js';
import { fontOK } from '../src/view/assistant.js';

test('主役：peak がいちばん大きい子・同じなら長く生きた子・まざった系統はのぞく・前の星からもどった系統は いまの数で', () => {
  const s = grow('land-rock-1', { gather: 300, form: 'rock', ticks: 12000 }), v = view(s), G = s.lineages[0].genome;
  const a = shareHero(s, v);
  assert.deepEqual(shareHero(s, view(s)), a, '同じ状態なら同じ子');
  const born = v.tick - v.planet.age, built = new Set(s.civs.filter((c) => c.born >= born).map((c) => c.lineageId)); // 町をつくった系統（12/13 その2）
  const pool = s.lineages.filter((L) => L.why !== 'merged' && L.born >= born && (!built.size || built.has(L.id)));
  assert.ok(built.size > 0 && built.has(a.id), '町のある星は 町をつくった子');
  assert.equal(s.lineages.find((L) => L.id === a.id).peak, Math.max(...pool.map((L) => L.peak)));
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
  // 見た目の足し（葉・警告色）は 窓と写すで同じ1つ（12/13 その2：look-dna.js）
  assert.match(js, /import \{ lookDna \} from '\.\/look-dna\.js'/);
  assert.match(win, /from '\.\.\/look-dna\.js'/);
  assert.doesNotMatch(js + win, /0\.35 \+ 0\.65 \*/, 'lookDna の中身を ほかに書かない');
  const G = { dna: { seed: 1 }, photo: 0.6 };
  assert.deepEqual(lookDna(G.dna, G, { toxin: 0.9, colorful: 1 }), { seed: 1, leaf: 0.6, warn: 0.9 });
  assert.equal(lookDna(G.dna, { photo: 0 }, { toxin: 0, colorful: 0 }), G.dna, '足す物がなければ そのまま');
});

test('主役：この星で町をつくった系統がいれば その中から（数の多い海の子より）', () => {
  const s = grow('land-rock-1', { gather: 300, form: 'rock', ticks: 12000 }), G = s.lineages[0].genome;
  const vv = { tick: 1000, planet: { age: 800, rare: null }, civs: [], lineages: [] };
  const st = { lineages: [
    { id: 'F', born: 300, peak: 900, extinct: null, genome: G, pops: {} }, // 海の魚（多い）
    { id: 'T', born: 400, peak: 60, extinct: 980, genome: G, pops: {} }, // 町をつくった（もういない）
    { id: 'U', born: 400, peak: 80, extinct: null, genome: G, pops: {} },
  ], civs: [{ id: 'C1', lineageId: 'T', born: 600, state: 'ruin' }] };
  assert.equal(shareHero(st, vv).id, 'T');
  st.civs.push({ id: 'C2', lineageId: 'U', born: 700, state: 'alive' });
  assert.equal(shareHero(st, vv).id, 'U', '町をつくった子の中では peak が大きい子');
  st.civs = [{ id: 'C0', lineageId: 'T', born: 100, state: 'ruin' }]; // 前の星の町は数えない
  assert.equal(shareHero(st, vv).id, 'F');
});

test('写すの窓の切り方：窓に出ている物が なるべく入る所・なければ いつもの位置', () => {
  const H = 260, h = 140, room = H - h;
  assert.equal(cropTop(H, h, [], 0.62), Math.round(room * 0.62), '物がなければ前と同じ');
  assert.equal(cropTop(H, h, [{ y0: 150, y1: 200, kind: 'cr' }], 0.62), Math.round(room * 0.62), '入っていれば動かさない');
  const up = cropTop(H, h, [{ y0: 20, y1: 40, kind: 'cr', lid: 'J' }], 0.62); // 空の高い所のクラゲ
  assert.ok(up <= 20, `空の高い子が入るように上へ：${up}`);
  const keep = cropTop(H, h, [{ y0: 20, y1: 40, kind: 'cr' }, { y0: 170, y1: 210, kind: 'bd' }, { y0: 160, y1: 205, kind: 'cr', lid: 'H' }], 0.62, 'H');
  assert.equal(keep, Math.round(room * 0.62), '町と主役が手前にいる時は 上へ動かして切らない');
  assert.equal(cropTop(H, h, [{ y0: 230, y1: 258, kind: 'bd' }], 0.62), Math.round(room * 0.62), '下へは動かさない（空と地平を残す）');
  assert.equal(cropTop(100, 120, [{ y0: 0, y1: 10, kind: 'cr' }], 0.62), 0, '窓が切る高さより低い時');
  for (const o of [up, keep]) assert.ok(Number.isInteger(o) && o >= 0 && o <= room);
});
