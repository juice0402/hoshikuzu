// ルール版5：地域を景色の地図から・まざる子・植物の進化・化石の地層
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createUniverse, act, step, runFor, view, derive, strataLayers, checkInvariants } from '../src/sim/world.js';
import { fuseGenome, takeoverGenome, firstGenome, withGenes, withParts } from '../src/sim/genome.js';
import { regionGeo, regionAt, lookMaps, rollRare, MW, MH } from '../src/sim/geo.js';
import { RULE_VERSION } from '../src/sim/params.js';

function born(seed, choice = 'rock') {
  const s = createUniverse(seed);
  for (let i = 0; i < 160; i++) act(s, 'gather');
  step(s); act(s, 'form', choice); step(s);
  return s;
}
const sum = (o) => Object.values(o).reduce((a, x) => a + x, 0);

test('地域は景色の地図から：陸・岸・浅い海・深い海、面積の合計は1、水がふえると海が広がる', () => {
  const s = born('geo-a');
  const v = view(s), ids = v.planet.regions.map((g) => g.id);
  for (const id of ['r0', 'r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7']) assert.ok(ids.includes(id), id);
  assert.ok(Math.abs(sum(derive(s.planet).area) - 1) < 0.01, '面積の合計は1');
  const key = s.planet.key, dry = regionGeo(key, 0.2), wet = regionGeo(key, 0.7);
  assert.ok(wet.area.r3 + wet.area.r7 > dry.area.r3 + dry.area.r7 + 0.3, '水がふえると海が広い');
  assert.ok(dry.area.r0 < dry.area.r2, '極地の陸はせまい（緯度で面積が小さい）');
  assert.ok(regionGeo(key, 0.2).stat.r0.lat > regionGeo(key, 0.2).stat.r2.lat);
  // 1マスの地域は、面積を数えたときと同じ
  const m = lookMaps(key), count = {};
  for (let i = 0; i < MW * MH; i += 7) { const id = regionAt(m, i, 0.45); count[id] = (count[id] || 0) + 1; }
  assert.ok(count.r3 && count.r7 && (count.r1 || count.r5), '浅い海・深い海・温帯がある');
  // 気温：赤道の陸は極地の陸よりあたたかい・深い海はゆれが小さい
  const R = Object.fromEntries(v.planet.regions.map((g) => [g.id, g]));
  assert.ok(R.r2.temperature > R.r0.temperature + 15);
  assert.ok(Math.abs(R.r7.temperature - v.planet.temperature) < Math.abs(R.r0.temperature - v.planet.temperature));
});

test('めったに出ない地形のある星は、地域 r8（せまい）がふえ、その緯度の陸と岸につながる', () => {
  let found = null;
  for (let k = 0; k < 400 && !found; k++) { const key = `rare-r-${k}:ア`; if (rollRare(key, { choice: 'mystic' })) found = k; }
  assert.ok(found != null);
  // 地図の key が同じになるよう、名前を合わせた星を作る
  for (let k = 0; k < 120; k++) {
    const s = born(`rare-w-${k}`, 'mystic'), p = s.planet;
    if (!p.rare) continue;
    const r8 = p.regions.find((g) => g.id === 'r8');
    assert.ok(r8, 'r8 がある');
    const a = derive(p).area.r8;
    assert.ok(a > 0 && a < 0.1, `せまい（${a}）`);
    assert.equal(p.rareNb.length, 2);
    runFor(s, 300);
    assert.deepEqual(checkInvariants(s), []);
    return;
  }
  assert.fail('めったに出ない地形の星が見つからない');
});

test('前のセーブ（ルール版4・地域4つ）は、新しいルールでそのまま続く', () => {
  const s = born('old-save');
  runFor(s, 1500);
  // ルール版4の形にもどす（地域4つ・key なし）
  const p = s.planet;
  p.regions = p.regions.filter((g) => ['r0', 'r1', 'r2', 'r3'].includes(g.id)).map(({ id, name, offset, ocean, temperature, nutrient, plantBiomass, plantCenter }) => ({ id, name, offset, ocean, temperature, nutrient, plantBiomass, plantCenter }));
  delete p.key; delete p.rare; delete p.rareNb;
  for (const L of s.lineages) for (const k of Object.keys(L.pops)) if (!['r0', 'r1', 'r2', 'r3'].includes(k)) delete L.pops[k];
  s.ruleVersion = 4;
  const popAll = () => s.lineages.filter((L) => !L.extinct).reduce((a, L) => a + sum(L.pops), 0), before = popAll();
  assert.ok(view(s).planet.regions.length === 4, '移しかえの前でも見られる');
  step(s);
  assert.equal(s.ruleVersion, RULE_VERSION);
  assert.equal(s.planet.regions.length >= 8, true);
  assert.ok(s.planet.key);
  assert.ok(popAll() > before * 0.8, `命の数はそのまま（${Math.round(before)} → ${Math.round(popAll())}）`);
  runFor(s, 500);
  assert.deepEqual(checkInvariants(s), []);
});

test('岸をとおって、命が海から陸へ広がる（いくつかの星のどこかで）', () => {
  let land = 0;
  for (const seed of ['shore-0', 'shore-1', 'shore-2', 'shore-3']) {
    const s = born(seed);
    runFor(s, 3000);
    const v = view(s);
    if (v.lineages.some((l) => ['r0', 'r1', 'r2', 'r4', 'r5', 'r6'].some((r) => (l.pops[r] || 0) > 5))) land++;
  }
  assert.ok(land >= 2, `陸か岸に命がいる星 ${land}`);
});

test('まざる子：共生の相手と体の部品・色・性質がまざる／すみつく命は相手の体をのっとる', () => {
  const a = withGenes({ ...firstGenome('fa', { temperature: 15, o2ratio: 0.2 }), photo: 0, symbiosis: 0.9, parasite: 0.1 });
  const h = withGenes({ ...firstGenome('fh', { temperature: 25, o2ratio: 0.2 }), photo: 0.9 });
  a.dna = withParts({ ...a.dna, hue: 20, hornDev: 0, wingDev: 0, tailDev: 0, eyeDev: 0.2, parts: undefined });
  h.dna = withParts({ ...h.dna, hue: 140, hornDev: 0.9, wingDev: 0.8, tailDev: 0.9, eyeDev: 0.9, bodyPlan: 'quad', legDev: 0.7, parts: undefined });
  let fromHost = 0, photo = 0;
  for (let k = 0; k < 12; k++) {
    const c = fuseGenome(a, h, `k${k}`);
    if (['hornDev', 'wingDev', 'tailDev', 'eyeDev'].some((o) => c.dna[o] === h.dna[o])) fromHost++;
    if (c.photo > 0.6) photo++;
    assert.ok(c.dna.hue > 0 && c.dna.hue < 150, `色は2つの間（${c.dna.hue}）`);
    assert.ok(c.symbiosis < a.symbiosis);
  }
  assert.ok(fromHost >= 10, '相手の部品をもらう');
  assert.ok(photo >= 10, '光合成の相手とまざると光合成する');
  const t = takeoverGenome({ ...a, parasite: 0.9 }, h, 'k0');
  assert.equal(t.dna.bodyPlan, 'quad');
  assert.equal(t.dna.hornDev, h.dna.hornDev);
  assert.equal(t.dna.hue, a.dna.hue, '色は自分');
  assert.equal(t.tempCenter, h.tempCenter, '相手の場所に合う');
});

test('植物の進化：食べられる場所では、とげ・毒・高い木がのびる', () => {
  const s = born('plant-evo');
  runFor(s, 200);
  const p = s.planet;
  for (const g of p.regions) { g.plantBiomass = 0.6; g.nutrient = 0.6; }
  const g0 = firstGenome('grazer', { temperature: p.regions[1].temperature, o2ratio: 0.2 });
  const genome = withGenes({ ...g0, respiration: 'chemo', meat: 0, toxin: 0, tempWidth: 60, birthRate: 0.2, dna: { ...g0.dna, bodyPlan: 'quad', legDev: 0.6, finDev: 0, bodyW: 0.3, bodyH: 0.3, hornDev: 0 } });
  s.lineages.push({ id: 'L950', parentId: null, gen: 0, born: s.tick, extinct: null, genome, pops: { r1: 4000 }, low: 0, peak: 0, why: null });
  for (let i = 0; i < 1500; i++) { step(s); const L = s.lineages.find((x) => x.id === 'L950'); if (L && !L.extinct) L.pops.r1 = Math.max(L.pops.r1 || 0, 3000); }
  const R = Object.fromEntries(p.regions.map((g) => [g.id, g])), def = (g) => Math.max(g.thorn, g.toxin, g.tall);
  assert.ok(def(R.r1) > 0.3, `食べられた温帯の草が身を守る（${def(R.r1)}）`);
  assert.deepEqual(checkInvariants(s), []);
});

test('化石：古い絶滅系統は、分かれ目の特徴だけ地層に残る（古い順・2〜6層）', () => {
  const s = born('strata');
  runFor(s, 100);
  const g = firstGenome('fossil', { temperature: 10, o2ratio: 0.2 });
  for (let i = 0; i < 260; i++) s.lineages.push({ id: `F${i}`, parentId: null, gen: 1, born: i * 10, extinct: i * 10 + 5, genome: withGenes({ ...g, dna: { ...g.dna, bodyPlan: i < 130 ? 'blob' : 'quad', hue: i } }), pops: {}, low: 0, peak: 40 + (i % 7) * 10, why: 'temp' });
  step(s);
  assert.ok(s.lineages.filter((L) => L.extinct).length <= 80);
  assert.ok(s.strata.length > 0 && s.strata.length <= 120);
  assert.ok((s.eras || []).length >= 1, '古い物は時代にまとまる');
  s.tick += 5000;
  const L = strataLayers(s);
  assert.ok(L.length >= 2 && L.length <= 6);
  assert.equal(L[0].plan, 'blob', 'いちばん下は古い時代');
  for (let i = 1; i < L.length; i++) assert.ok(L[i].t >= L[i - 1].t);
});
