import { test } from 'node:test';
import assert from 'node:assert/strict';
import { relations } from '../src/sim/ecology.js';
import { traits, firstGenome, mutateGenome, withGenes, withParts } from '../src/sim/genome.js';
import { createUniverse, act, step, runFor, view } from '../src/sim/world.js';
import { ENERGY } from '../src/sim/civ.js';
import { drawTrace, T_SIZE } from '../src/art/traces.js';
import { inspectPixels } from '../src/art/raster.js';

// 見た目と遺伝子を指定した系統を作る（関係の式だけをためす）
function lin(id, gene, dna, pops = { r1: 400 }) {
  const g = withGenes({ ...firstGenome(`t-${id}`, { temperature: 15, o2ratio: 0.2 }), ...gene });
  g.dna = withParts({ ...g.dna, ...dna, parts: undefined }); // 器官の値を指定したら、部位もそれに合わせる（ルール版6）
  return { id, genome: g, pops };
}
const rel = (list) => relations(list, new Map(list.map((L) => [L.id, traits(L.genome)])), ['r1']);
const BIG = { bodyW: 0.9, bodyH: 0.9, eyeDev: 0.9, eyeCount: 2, legDev: 0.8, bodyPlan: 'quad', hornDev: 0 };
const SMALL = { bodyW: 0.2, bodyH: 0.2, hornDev: 0, legDev: 0.3, bodyPlan: 'quad', tailDev: 0, wingDev: 0, finDev: 0 };

test('かる系統は、小さくて守りの弱い系統を食べる（相手は死に、かる側は食べ物を得る）', () => {
  const e = rel([lin('P', { meat: 0.9, cooperation: 0.3 }, BIG, { r1: 100 }), lin('Q', { meat: 0.1, toxin: 0 }, { ...SMALL, sat: 40, pattern: 'none' })]);
  assert.ok(e.kill.Q.r1 > 0, '食べられる');
  assert.ok(e.prey.P.r1 > 0, '食べ物になる');
  assert.equal(e.kill.P.r1, 0);
});

test('毒と警告色はさけられ、毒のない系統でも似た色なら少しさけられる（擬態）', () => {
  const P = lin('P', { meat: 0.9 }, BIG, { r1: 100 });
  const toxic = lin('T', { meat: 0.1, toxin: 0.9 }, { ...SMALL, hue: 30, sat: 75, pattern: 'spots' }, { r1: 400 });
  const mimic = lin('M', { meat: 0.1, toxin: 0 }, { ...SMALL, hue: 34, sat: 75, pattern: 'spots' }, { r1: 200 });
  const plain = lin('N', { meat: 0.1, toxin: 0 }, { ...SMALL, hue: 210, sat: 75, pattern: 'spots' }, { r1: 200 });
  const e = rel([P, toxic, mimic, plain]);
  assert.ok(e.kill.T.r1 / 400 < (e.kill.N.r1 / 200) * 0.3, '毒のある目立つ系統はあまり食べられない（1体あたり）');
  assert.ok(e.mimic.M > 0.2 && e.kill.M.r1 < e.kill.N.r1, '似た色の系統は、似ていない系統より食べられにくい');
  assert.ok(e.hurt.P.r1 >= 0);
});

test('すみ分け：生き方がちがう系統どうしは、同じ場所で押し合いにくい', () => {
  const a = lin('A', { meat: 0.1 }, SMALL), same = lin('B', { meat: 0.1 }, SMALL), other = lin('C', { meat: 0.9, photo: 0.9 }, BIG);
  const e1 = rel([a, same]), e2 = rel([a, other]);
  assert.ok(e1.crowd.A.r1 > e2.crowd.A.r1 * 1.5);
});

test('共生：たすけあう相手と、すみつく相手', () => {
  const host = lin('H', { meat: 0.1 }, BIG, { r1: 600 });
  const mutual = lin('U', { symbiosis: 0.9, parasite: 0.1 }, SMALL, { r1: 100 });
  const para = lin('X', { symbiosis: 0.9, parasite: 0.9 }, SMALL, { r1: 100 });
  const e1 = rel([host, mutual]), e2 = rel([host, para]);
  assert.equal(e1.host.U, 'H');
  assert.ok(e1.symB.U.r1 > 1 && e1.symB.H.r1 > 1, 'どちらも得');
  assert.ok(e2.symB.X.r1 > 1 && e2.symD.H.r1 > 0, '相手は弱る');
});

test('遺伝子は変異で大きく跳ぶことがあり、前のセーブのゲノムにも新しい遺伝子が足される', () => {
  const old = { ...firstGenome('old', { temperature: 10, o2ratio: 0.2 }) };
  delete old.meat; old.diet = 'omni';
  assert.equal(withGenes(old).meat, 0.4);
  let g = withGenes(old), far = 0;
  for (let i = 0; i < 200; i++) { const c = mutateGenome(g, `k${i}`); if (Math.abs(c.toxin - g.toxin) > 0.3 || Math.abs(c.photo - g.photo) > 0.3) far++; }
  assert.ok(far > 0, 'ときどき大きく変わる');
});

test('系統がいっぱいでも、新しい枝分かれは止まらない（いちばん少ない系統が押し出される）', () => {
  const s = createUniverse('cap-1');
  for (let i = 0; i < 160; i++) act(s, 'gather');
  step(s); act(s, 'form', 'rock'); step(s);
  runFor(s, 6000);
  const ids = new Set(view(s).lineages.map((l) => l.id));
  if (ids.size >= 20) {
    runFor(s, 3000);
    assert.ok(view(s).lineages.some((l) => !ids.has(l.id)), '新しい系統が入っている');
  }
  assert.ok(view(s).lineages.length <= 24 + 8);
});

test('町は組み合わせで決まる（エネルギーの道・手段）・同じ地域の町は出会う', () => {
  const s = createUniverse('civ-mix');
  for (let i = 0; i < 160; i++) act(s, 'gather');
  step(s); act(s, 'form', 'rock'); step(s); runFor(s, 50);
  for (const [id, sym] of [['L901', 0.9], ['L902', 0.9]]) {
    const g = firstGenome(id, { temperature: s.planet.regions[1].temperature, o2ratio: 0 });
    const genome = withGenes({ ...g, respiration: 'chemo', brainPotential: 1, cooperation: 1, tempWidth: 60, symbiosis: sym, meat: 0.1, dna: withParts({ ...g.dna, armDev: 0.8, bodyPlan: 'quad', legDev: 0.8, finDev: 0, tentacleDev: 0, wingDev: 0 , parts: undefined }) }); // 陸にすむ体（同じ地域にとどまる）
    s.lineages.push({ id, parentId: null, gen: 0, born: s.tick, extinct: null, genome, pops: { r1: 1500 }, low: 0, peak: 0, why: null });
  }
  for (let i = 0; i < 600 && s.civs.filter((c) => c.state === 'alive').length < 2; i++) step(s);
  for (let i = 0; i < 20; i++) step(s);
  const civs = s.civs.filter((c) => c.lineageId === 'L901' || c.lineageId === 'L902');
  assert.ok(civs.length >= 1);
  for (const c of civs) { assert.ok(ENERGY.includes(c.energy)); assert.ok(['arms', 'tentacle', 'symbiosis', 'swarm'].includes(c.means)); }
  if (civs.filter((c) => c.state === 'alive').length >= 2) assert.ok(s.events.some((e) => e.type === 'contact') || s.history.some((e) => e.type === 'contact'));
});

test('命の跡の絵（塚・巣・サンゴ・骨）は1つのかたまり', () => {
  for (const kind of ['mound', 'nest', 'reef', 'bones']) for (let k = 0; k < 8; k++) {
    const img = drawTrace(kind, `t${k}`, { hue: k * 40, accentHue: k * 40 + 150 }, k / 8);
    assert.equal(img.pixels.length, T_SIZE);
    assert.ok(inspectPixels(img.pixels).filled > 10, kind);
  }
});
