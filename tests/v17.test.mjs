// ルール版17（12/13 しょーくん「町が星を変える→次の命・命が景色を変える」）：
//   町の手入れ（畑・ため池・石の道・木を切る）が土地に残り、町がなくても ゆっくりもどる（石の道はもっと長く）・浅い海の町は岸の土地を
//   その土地に合う命がふえる・町の家畜（tame）が町のあとで野生にもどる（ノラ〇〇）・森が雨をよぶ・群れて草を食べる命で草原に・水べのすみか作りが ため池を作る
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createUniverse, act, step, view, checkInvariants } from '../src/sim/world.js';
import { COEF, RULE_VERSION } from '../src/sim/params.js';
import { withGenes, traits } from '../src/sim/genome.js';
import { randomDNA } from '../src/art/creature.js';
import { partsFromDna, syncDevs } from '../src/sim/body.js';
import { changeLine, fontOK } from '../src/view/assistant.js';
import { landNow, landSig, thinOf } from '../src/view/land/marks.js';
import { drawMark } from '../src/art/marks.js';

test('ルール版は17より新しい', () => assert.ok(RULE_VERSION >= 17)); // 12/14 ルール版18

const born = (seed, choice = 'rock') => { const s = createUniverse(seed); for (let i = 0; i < 300; i++) act(s, 'gather'); step(s); act(s, 'form', choice); step(s); return s; };
const civStar = (() => {
  for (const seed of ['v11a', 'v11b', 'v11c', 'v11d', 'v11e', 'v11f']) {
    const s = born(seed, 'ice');
    for (let i = 0; i < 3000 && !s.civs.some((c) => c.state === 'alive'); i++) step(s, 12);
    if (s.civs.some((c) => c.state === 'alive')) return s;
  }
  throw new Error('町のある星が見つからない');
})();
const LAND = 'r1';
// 草を食べる四つ足（家畜になれる体）
const grazer = (seed) => {
  const d0 = { ...randomDNA(seed), bodyPlan: 'quad', bodyW: 0.5, bodyH: 0.5, finDev: 0, tentacleDev: 0 };
  d0.legDev = Math.max(0.5, d0.legDev);
  const dna = syncDevs({ ...d0, parts: partsFromDna(d0) });
  return withGenes({ dna, tempCenter: 15, tempWidth: 40, birthRate: 0.5, brainPotential: 0.1, cooperation: 0.3, symbiosis: 0, mutationRate: 0.2, meat: 0.05, toxin: 0, photo: 0, parasite: 0, builder: 0, herd: 0.8 });
};
// 陸の町（育てる・水・運ぶ・木）と、そのそばの草食の子。毎 tick 数をそろえて、町と子が その土地にいつづける
function farmTown() {
  const s = structuredClone(civStar), c = s.civs.find((x) => x.state === 'alive'), L = s.lineages.find((x) => x.id === c.lineageId);
  for (const o of s.civs) if (o !== c) o.state = 'ruin';
  c.home = LAND; c.moveAt = null; c.material = 'wood'; c.dormant = null;
  c.techs = [...(c.techs || []), ...['grow', 'water', 'carry'].map((fn, i) => ({ id: `${c.id}.t17${i}`, fn, mat: 'wood', en: 'sun', how: 'shape', lv: 1, sig: `t17${fn}`, t: s.tick }))];
  const T = s.lineages.find((x) => !x.extinct && x.id !== L.id);
  T.genome = grazer('v17-graze');
  const keep = () => { for (const k of Object.keys(L.pops)) L.pops[k] = 0; L.pops[LAND] = 600; L.extinct = null; for (const k of Object.keys(T.pops)) T.pops[k] = 0; T.pops[LAND] = 200; T.extinct = null; };
  const g = s.planet.regions.find((x) => x.id === LAND); g.plantBiomass = Math.max(0.4, g.plantBiomass);
  return { s, c, L, T, g, keep };
}

test('森が多いほど しめる・ため池は しめる・木を切ると かわく（窓の雨も同じ向き）', () => {
  const s = born('v17-wet'), g = s.planet.regions.find((x) => x.id === LAND), wet = () => view(s).planet.regions.find((x) => x.id === LAND).wet;
  g.plantBiomass = 0.05; const dry = wet();
  g.plantBiomass = 0.9; const green = wet();
  assert.ok(green > dry, `森 ${green} > はだか ${dry}`);
  g.pond = 1; const pond = wet(); delete g.pond;
  g.cut = 1; const cut = wet(); delete g.cut;
  assert.ok(pond > green && cut < green, `ため池 ${pond}・木を切る ${cut}`);
  const v = view(s); v.planet.regions.forEach((x) => { x.plant = 0.9; x.cut = 0; });
  const lush = landNow(v).rainK; v.planet.regions.forEach((x) => { x.plant = 0.1; x.cut = 0.8; });
  assert.ok(lush > landNow(v).rainK, '森の星は雨が多い・木を切った星は少ない');
});

test('町の手入れが土地に残る：育てる→畑・水→ため池・運ぶ→石の道・木の材料→木を切る。家畜も1つ', () => {
  const { s, c, T, g, keep } = farmTown();
  for (let i = 0; i < 900; i++) { keep(); step(s); }
  assert.equal(c.state, 'alive');
  for (const k of ['field', 'pond', 'road', 'cut']) assert.ok((g[k] || 0) > 0.1, `${k} ${g[k]}`);
  assert.ok(g.field > 0.2, `畑は15分で見える ${g.field}`);
  assert.equal(c.tame, T.id, '草を食べる子が家畜に');
  assert.equal(s.tameB[T.id], LAND);
  assert.ok(s.events.some((e) => e.type === 'land' && e.tags.kind === 'field'), '畑ができた できごと');
  assert.deepEqual(checkInvariants(s), []);
});

test('浅い海の町は、いちばん多くすむ岸の土地を手入れする（深い海の町は なし）', () => {
  const { s, c, L } = farmTown();
  c.home = 'r3';
  const keep = () => { for (const k of Object.keys(L.pops)) L.pops[k] = 0; L.pops.r3 = 600; L.pops.r6 = 80; L.extinct = null; };
  for (let i = 0; i < 600; i++) { keep(); step(s); }
  const R = (id) => s.planet.regions.find((x) => x.id === id);
  assert.ok((R('r6').field || 0) > 0.1, `赤道の岸 ${R('r6').field}`);
  assert.ok(!R('r3').field, '海そのものには畑はできない');
});

test('町がなくなると土地はゆっくりもどる・石の道は長く残る・木がもどると「森がもどってきた」', () => {
  const s = born('v17-back'), g = s.planet.regions.find((x) => x.id === LAND);
  Object.assign(g, { field: 0.8, road: 0.8, cut: 0.8 });
  let regrow = false;
  for (let i = 0; i < 1500; i++) { step(s, 12); if (!regrow && i % 20 === 0) regrow = s.events.some((e) => e.type === 'land' && e.tags.kind === 'regrow'); }
  assert.ok(g.field < 0.4 && (g.cut || 0) < 0.1, `畑 ${g.field}・切ったあと ${g.cut}`);
  assert.ok(g.road > g.field * 1.5, `道 ${g.road} は畑 ${g.field} より残る`);
  assert.ok(regrow, '森がもどってきた');
});

test('町がうつると、家畜は その土地で野生にもどる → 新しい系統「ノラ〇〇」（親の体・群れやすい）', () => {
  const { s, c, L, T, keep } = farmTown();
  for (let i = 0; i < 300 && c.tame !== T.id; i++) { keep(); step(s); }
  assert.equal(c.tame, T.id);
  const other = 'r2', n0 = s.lineages.length;
  for (let i = 0; i < COEF.civMoveHold + 20; i++) { for (const k of Object.keys(L.pops)) L.pops[k] = 0; L.pops[LAND] = 60; L.pops[other] = 600; T.pops[LAND] = 200; T.extinct = null; step(s); }
  assert.equal(c.home, other, '町はうつった');
  const N = s.lineages.find((x) => x.nora === c.id);
  assert.ok(N, `ノラの系統（系統 ${n0} → ${s.lineages.length}）`);
  assert.equal(N.parentId, T.id);
  assert.ok(N.name && N.name.kind === 'ノラ', JSON.stringify(N.name));
  assert.ok(traits(N.genome).herd >= traits(T.genome).herd);
  assert.equal(N.genome.dna.bodyPlan, T.genome.dna.bodyPlan, '体の形は同じ（見てわかる親子）');
  const ev = s.events.find((e) => e.type === 'nora');
  assert.ok(ev && ev.target === N.id);
  assert.deepEqual(checkInvariants(s), []);
});

test('群れて草を食べる命が多い陸は草原に（高い木がへる）', () => {
  const { s, T, g } = farmTown();
  s.civs = [];
  g.tall = 0.6;
  for (let i = 0; i < 3000; i++) { for (const k of Object.keys(T.pops)) T.pops[k] = 0; T.pops[LAND] = 3000; T.extinct = null; step(s); }
  assert.ok((g.meadow || 0) > 0.2, `草原 ${g.meadow}`);
  assert.ok(g.tall < 0.6, `高い木 ${g.tall}`);
});

test('同じ星・同じ操作なら同じ土地（くりかえし）', () => {
  const a = farmTown(), b = farmTown();
  for (let i = 0; i < 400; i++) { a.keep(); step(a.s); b.keep(); step(b.s); }
  assert.deepEqual(a.s.planet.regions.map((g) => [g.field, g.pond, g.road, g.cut, g.meadow]), b.s.planet.regions.map((g) => [g.field, g.pond, g.road, g.cut, g.meadow]));
});

test('前のセーブ（ルール版16）は 新しい土地なしで そのまま続く', () => {
  const s = structuredClone(civStar); s.ruleVersion = 16; delete s.tameB; delete s.noraQ;
  for (const g of s.planet.regions) for (const k of ['field', 'pond', 'road', 'cut', 'meadow']) delete g[k];
  step(s); assert.equal(s.ruleVersion, RULE_VERSION); assert.deepEqual(checkInvariants(s), []);
});

test('窓：土地のしるし・若木のへり方・AIのことば', () => {
  const v = view(civStar);
  v.planet.regions.forEach((g) => Object.assign(g, { field: 0, pond: 0, road: 0, cut: 0, meadow: 0 }));
  const a = landSig(landNow(v));
  v.planet.regions.find((g) => g.id === LAND).field = 0.6;
  assert.notEqual(landSig(landNow(v)), a, '畑ができると場所を作りなおす');
  assert.equal(thinOf({ meadow: 0, cut: 0 }), 0);
  assert.ok(thinOf({ meadow: 1, cut: 0 }) > 0.3 && thinOf({ meadow: 1, cut: 1 }) <= 0.75);
  const colors = { soil: [120, 90, 60], grass: [80, 140, 70], stone: [140, 140, 130], water: [60, 110, 160], crop: [200, 180, 60], flower: [240, 140, 180], wood: [110, 80, 50], moss: [90, 120, 80] };
  for (const kind of ['field', 'bloom', 'pond', 'stones', 'stump', 'sprout']) {
    const img = drawMark(kind, 'v17', colors), used = new Set(img.pixels.flat().filter(Boolean));
    assert.ok(used.size >= 3, `${kind} の色 ${used.size}`);
    for (const r of used) assert.ok(img.palette[r], `${kind} の役わり ${r} に色`);
    assert.ok(img.pixels.slice(0, 16).every((row) => row.every((x) => !x)) || kind === 'stump' || kind === 'sprout', `${kind} は地面にはりつく平たい絵`);
  }
  const lines = [
    changeLine({ type: 'land', tags: { kind: 'field' } }, v), changeLine({ type: 'land', tags: { kind: 'pond', by: 'life' } }, v),
    changeLine({ type: 'land', tags: { kind: 'regrow' } }, v), changeLine({ type: 'tame', target: v.lineages[0].id, tags: {} }, v), changeLine({ type: 'nora', target: v.lineages[0].id, tags: {} }, v),
  ];
  for (const x of lines) assert.ok(x && fontOK(x) && !/[0-9]/.test(x), x);
});
