// ルール版18（12/14 しょーくん「1〜3をバランスよく」）：
//   町のけむりで星があたたまる（火と電気の町ほど・草木が吸う）・すすの土地で 暗い色の子がまぎれる（すすの色に・流れると もどる）
//   くだける前に 保管庫が 町の家畜とノラの子と 草の種を守る・前の星の遺跡が 窓に 半分うもれて
//   と、ルール版17 の直し：景色の変化（land の tags.kind）が「命が陸へ」の節目・年表・しるしの cause になっていた
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createUniverse, act, step, runFor, view, checkInvariants, canAct, smokeHeat, colonyOf } from '../src/sim/world.js';
import { arkOf } from '../src/sim/nature.js';
import { COEF, RULE_VERSION } from '../src/sim/params.js';
import { adaptAll } from '../src/sim/pulse.js';
import { addEvent, eventText } from '../src/sim/events.js';
import { changeLine, crisisLines, timeline, fontOK } from '../src/view/assistant.js';
import { sunken } from '../src/view/land/town.js';

test('ルール版は18より上（18の町が星を変えるは19でもつづく）', () => assert.ok(RULE_VERSION >= 18));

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
const R = (s, id) => s.planet.regions.find((x) => x.id === id);
// 陸の町を1つだけ（エネルギーの道 en の発明を5つ）。毎 tick 数をそろえて、町が その土地にいつづける
function town(en) {
  const s = structuredClone(civStar), c = s.civs.find((x) => x.state === 'alive'), L = s.lineages.find((x) => x.id === c.lineageId);
  for (const o of s.civs) if (o !== c) o.state = 'ruin';
  c.home = LAND; c.moveAt = null; c.dormant = null; c.energy = en; c.energies = [en];
  c.techs = ['shelter', 'food', 'light', 'store', 'talk'].map((fn, i) => ({ id: `${c.id}.t18${i}`, fn, mat: 'stone', en, how: 'shape', lv: 3, sig: `t18${fn}${en}`, t: s.tick }));
  const keep = () => { for (const k of Object.keys(L.pops)) L.pops[k] = 0; L.pops[LAND] = 700; L.extinct = null; c.state = 'alive'; c.dormant = null; };
  s.planet.smoke = 0; for (const g of s.planet.regions) delete g.soot;
  return { s, c, L, keep };
}

test('けむり：火の町は空にけむりをため、星をあたためる・光の町は ほとんど ためない', () => {
  const fire = town('fire'), sun = town('sun');
  for (let i = 0; i < 900; i++) { fire.keep(); step(fire.s); sun.keep(); step(sun.s); }
  const a = fire.s.planet.smoke, b = sun.s.planet.smoke;
  assert.ok(a > 0.2 && a > b * 10, `火 ${a}・光 ${b}`);
  assert.ok(smokeHeat(fire.s.planet) > smokeHeat(sun.s.planet) + 0.3, 'けむりの分 気温の目あてが上がる');
  assert.ok(view(fire.s).planet.smokeHeat > 0, '見た目にも わたす');
  assert.deepEqual(checkInvariants(fire.s), []);
});

test('けむりは ゆっくり ぬけ、草木の多い星ほど早い・あたたまった／はれた時の できごと', () => {
  const base = town('fire').s;
  for (const c of base.civs) c.state = 'ruin';
  base.planet.smoke = 3; // 4.5 度
  const green = structuredClone(base), bare = structuredClone(base);
  for (const g of green.planet.regions) g.plantBiomass = 0.8;
  for (const g of bare.planet.regions) g.plantBiomass = 0.01;
  step(green);
  assert.ok(green.events.some((e) => e.type === 'land' && e.tags.kind === 'smokeWarm'), 'あたたまってきた');
  for (let i = 0; i < 600; i++) { for (const g of green.planet.regions) g.plantBiomass = Math.max(g.plantBiomass, 0.6); step(green); step(bare); }
  assert.ok(green.planet.smoke < bare.planet.smoke && bare.planet.smoke < 3, `草木 ${green.planet.smoke}・はだか ${bare.planet.smoke}`);
  green.planet.smoke = 0.2; step(green);
  assert.ok(green.events.some((e) => e.type === 'land' && e.tags.kind === 'smokeCool'), 'はれてきた');
});

test('すす：火の町の手入れする土地は暗くなり、となりの陸は その半分ほど・光の町は ならない・雨で流れる', () => {
  const fire = town('fire'), sun = town('sun');
  for (let i = 0; i < 1500; i++) { fire.keep(); step(fire.s); sun.keep(); step(sun.s); }
  const land = R(fire.s, LAND).soot || 0, nb = R(fire.s, 'r5').soot || 0;
  assert.ok(land > 0.3, `町の土地 ${land}`);
  assert.ok(nb > 0.05 && nb < land, `となり ${nb}`);
  assert.ok(!R(sun.s, 'r3').soot, '海には つかない');
  assert.ok((R(sun.s, LAND).soot || 0) < 0.05, `光の町 ${R(sun.s, LAND).soot}`);
  assert.ok(fire.s.events.some((e) => e.type === 'land' && e.tags.kind === 'soot'), 'すすの できごと');
  assert.ok(view(fire.s).planet.regions.find((x) => x.id === LAND).soot > 0.3, '見た目にも わたす');
  const s = fire.s; for (const c of s.civs) c.state = 'ruin';
  for (let i = 0; i < 600; i++) step(s, 12);
  assert.ok((R(s, LAND).soot || 0) < land * 0.6, `流れる ${R(s, LAND).soot}`);
});

test('すすの色：すすの土地に まとまって すむ子は暗くなり、すすが流れると 明るく もどる（工業暗化）', () => {
  const s = structuredClone(civStar), p = s.planet, L = s.lineages.find((x) => !x.extinct && !s.civs.some((c) => c.lineageId === x.id));
  L.genome = { ...L.genome, dna: { ...L.genome.dna, light: 56, sootN: 0 } };
  for (const k of Object.keys(L.pops)) L.pops[k] = 0;
  L.pops[LAND] = 300;
  R(s, LAND).soot = 0.8;
  const ctx = { wet: () => 0.5, light: () => 1, hunted: new Map([[L.id, 60]]) };
  adaptAll(s, p, [L], 900, ctx, null);
  assert.equal(L.genome.dna.sootN, 1, 'すすの色に');
  assert.ok((L.adapt || []).some((a) => a.kind === 'soot'));
  const dark = L.genome.dna.light;
  R(s, LAND).soot = 0;
  adaptAll(s, p, [L], 900, ctx, null);
  assert.equal(L.genome.dna.sootN, 0, 'もとの色へ');
  assert.ok((L.adapt || []).some((a) => a.kind === 'fair'));
  assert.ok(L.genome.dna.light > dark - 1);
  // すすのない星では すすの色には ならない（ほかの見た目は かわってよい）
  const t = structuredClone(civStar), M = t.lineages.find((x) => x.id === L.id);
  for (const g of t.planet.regions) delete g.soot;
  adaptAll(t, t.planet, [M], 900, ctx, null);
  assert.ok(!(M.genome.dna.sootN > 0) && !(M.adapt || []).some((a) => a.kind === 'soot'));
});

// 防げない危機 → 崩壊（v9 と同じ流れ）。町の家畜とノラの子を そろえておく
function collapseWithStock() {
  const s = structuredClone(civStar), c = s.civs.find((x) => x.state === 'alive');
  const ark0 = new Set(arkOf(structuredClone(s), colonyOf(s.planet).region).map((a) => a.id)); // 保管庫と生きのびる子に もとから入る系統は のぞく
  const others = s.lineages.filter((L) => !L.extinct && L.id !== c.lineageId && !ark0.has(L.id));
  assert.ok(others.length >= 2, `家畜とノラにする系統 ${others.length}`);
  const T = others[0], N = others[1];
  T.nora = c.id; N.nora = c.id; // 町の家畜が野生にもどった子（家畜そのもの c.tame は 町が毎 tick えらびなおすので、ここでは ノラで たしかめる）
  for (const g of s.planet.regions) if (!g.ocean) g.plantBiomass = Math.max(g.plantBiomass, 0.4);
  s.crisis = { kind: 'hot', stage: 'peak', start: s.tick - 10, peakAt: s.tick - 5, end: s.tick + 24, defense: 0 };
  for (let i = 0; i < 4 && !s.planet?.shatter; i++) step(s, 12);
  return { s, T, N };
}
test('保管庫：くだける前に 町の家畜とノラの子と 草の種を守り、次の星で もどる・種をまく', () => {
  const { s, T, N } = collapseWithStock();
  assert.ok(s.phase === 'shatter');
  const stock = s.ark.filter((a) => a.how === 'stock').map((a) => a.L.id);
  assert.deepEqual(stock.sort(), [T.id, N.id].filter((id) => s.lineages.some((L) => L.id === id) || stock.includes(id)).sort(), 'ノラの子（家畜のすえ）');
  assert.ok(stock.length >= 1 && stock.length <= COEF.stockMax);
  assert.ok(s.seeds && s.seeds.amt >= 0.4, `草の種 ${JSON.stringify(s.seeds)}`);
  const ruin = s.oldRuins.at(-1);
  assert.ok(ruin.look && ruin.look.cultureSeed != null && ruin.look.material, '前の星の いちばん大きな町の見た目のもと');
  runFor(s, COEF.shatterTicks + 2);
  while (!canAct(s, 'pick')) act(s, 'gather'), step(s);
  act(s, 'pick', 'ice'); step(s); act(s, 'pick', 'rock'); step(s);
  act(s, 'comet'); step(s);
  for (let i = 0; i < 2000 && (s.ark?.length || s.seeds); i++) step(s, 12);
  assert.ok(!s.ark.length && !s.seeds, 'みんな もどり、種も まいた');
  for (const id of stock) assert.ok(s.lineages.some((L) => L.id === id && L.back === 1), `${id} がもどった`);
  assert.ok(s.history.some((e) => e.type === 'return' && e.tags.stock >= 1), '家畜も もどった できごと');
  const sow = s.history.find((e) => e.type === 'seeds');
  assert.ok(sow, '種をまいた できごと');
  assert.ok(s.milestones.some((m) => m.type === 'seeds'), '年表にも');
  assert.ok(crisisLines({ type: 'seeds', tags: { watch: true } }).length && crisisLines({ type: 'return', tags: { how: 'vault', stock: 1 } }).length);
  const v = view(s);
  assert.ok(v.oldRuins.length >= 1 && v.oldRuins.at(-1).look.cultureSeed != null, '窓に前の星の遺跡を わたす');
  assert.deepEqual(checkInvariants(s), []);
});

test('前の星の遺跡の絵：建物の下を うめて、上だけが地面から のぞく', () => {
  const n = 32, px = Array.from({ length: n }, (_, y) => Array.from({ length: n }, (_, x) => (y >= 10 && x >= 8 && x < 24 ? 3 : 0)));
  const img = { pixels: px, palette: [] }, out = sunken(img);
  assert.equal(out.pixels.length, n);
  const rows = out.pixels.map((r) => r.some((v) => v));
  assert.ok(rows[n - 1], '下の行まで 建物（地面の線に うまる）');
  assert.ok(rows.filter(Boolean).length < 22 * 0.7, `見える高さは 6割ほど ${rows.filter(Boolean).length}`);
  assert.equal(out.pixels[n - 1][7], 0);
});

test('景色の変化（ルール版17・18）は「命が陸へ」の節目・年表・しるしの cause にならない', () => {
  const s = structuredClone(civStar);
  act(s, 'nurture');
  for (const kind of ['field', 'pond', 'meadow', 'soot', 'smokeWarm']) addEvent(s, 'land', 'p0', { kind, region: LAND, watch: true }, true);
  const ev = s.events.filter((e) => e.type === 'land' && e.tags.kind);
  assert.ok(ev.length === 5 && ev.every((e) => !e.cause), 'しるしの cause なし');
  assert.ok(!s.milestones.some((m) => m.type === 'land' && m.tags.kind), '節目にしない');
  for (const e of ev) { const t = eventText(e); assert.ok(t && !t.includes('陸へ') && fontOK(t), t); }
  const v = view(s);
  assert.ok(timeline(v, 40).filter((x) => x.text === '命が 陸に あがった').length <= 1, '年表に出ない（ほんとうに陸へ上がった1回だけ）');
  assert.ok(changeLine({ type: 'land', tags: { kind: 'soot', watch: true } }, v), 'AI は言う');
  // 前の版のセーブ：まちがって節目になっていた分は のぞく
  const old = structuredClone(civStar);
  old.milestones.push({ type: 'land', t: old.tick, cycle: 0, tags: { kind: 'pond' } });
  old.ruleVersion = 17; step(old);
  assert.ok(!old.milestones.some((m) => m.type === 'land' && m.tags?.kind));
});

test('同じ seed・同じ操作なら同じ結果（けむり・すす・保管庫をふくむ）', () => {
  const a = collapseWithStock().s, b = collapseWithStock().s;
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  const f1 = town('fire'), f2 = town('fire');
  for (let i = 0; i < 200; i++) { f1.keep(); step(f1.s); f2.keep(); step(f2.s); }
  assert.equal(JSON.stringify(f1.s), JSON.stringify(f2.s));
});
