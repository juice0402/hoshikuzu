// ルール版8：季節・渡り・群れ（地域ごとの季節の強さ・冬のすごし方・群れ方）と、地上に降りたあとの星屑
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createUniverse, act, step, runFor, view, replay, checkInvariants } from '../src/sim/world.js';
import { traits, firstGenome, mutateGenome } from '../src/sim/genome.js';
import { winterFx, seasonAmp } from '../src/sim/nature.js';
import { COEF, RULE_VERSION } from '../src/sim/params.js';

function born(seed, choice = 'rock', tilt = null, ticks = 0) {
  const s = createUniverse(seed);
  for (let i = 0; i < 300; i++) act(s, 'gather');
  step(s); act(s, 'form', choice); step(s);
  if (tilt != null) s.planet.tilt = tilt;
  if (ticks) runFor(s, ticks);
  return s;
}
const alive = (s) => s.lineages.filter((L) => !L.extinct);

test('ルール版は8', () => assert.equal(RULE_VERSION, 8));

test('季節の強さ：極がいちばん強く・温帯は中くらい・赤道は弱い。海は弱め・深い海はほぼ0。傾きのない星でも少し', () => {
  const s = born('v8-amp', 'ice', 45), R = Object.fromEntries(view(s).planet.regions.map((g) => [g.id, g.season]));
  assert.ok(R.r0 > R.r1 && R.r1 > R.r2, `極 ${R.r0}・温帯 ${R.r1}・赤道 ${R.r2}`);
  assert.ok(R.r5 < R.r1 && R.r3 < R.r5 && R.r7 < 0.05, `岸 ${R.r5}・浅い海 ${R.r3}・深い海 ${R.r7}`);
  const v = view(s).planet;
  assert.ok(v.seasonAmp > 0 && v.seasonAmp <= 1);
  s.planet.tilt = 0; s.planet.ecc = 0; // 傾きもゆがみもない星は季節なし（12/9）
  for (const g of view(s).planet.regions) assert.equal(g.season, 0, `${g.id} ${g.season}`);
  assert.ok(view(s).planet.seasonAmp < v.seasonAmp);
});

test('traits の約束：winter・social・group の名前と値', () => {
  const g0 = firstGenome('v8-tr', { temperature: 15, o2ratio: 0.2 });
  let g = g0;
  for (let i = 0; i < 300; i++) {
    g = mutateGenome(g, `k${i}`, 2);
    const t = traits(g);
    assert.ok(['stay', 'sleep', 'migrate'].includes(t.winter), t.winter);
    assert.ok(['solo', 'pair', 'herd', 'colony'].includes(t.social), t.social);
    assert.ok(Number.isInteger(t.group) && t.group >= 1 && t.group <= 8);
    const [lo, hi] = { solo: [1, 1], pair: [2, 2], herd: [3, 8], colony: [3, 6] }[t.social];
    assert.ok(t.group >= lo && t.group <= hi, `${t.social} ${t.group}`);
    for (const k of ['winter', 'roam', 'herd']) assert.ok(g[k] >= 0 && g[k] <= 1, `${k} ${g[k]}`);
  }
  const t = traits(g0);
  assert.equal(traits({ ...g0, winter: 0.1, roam: 0.1 }).winter, 'stay');
  assert.equal(traits({ ...g0, winter: 0.8, roam: 0.1 }).winter, 'sleep');
  assert.equal(traits({ ...g0, winter: 0.1, roam: 0.9 }).winter, t.move >= COEF.wayMove ? 'migrate' : 'sleep', '渡るのは動ける体だけ');
  assert.equal(traits({ ...g0, herd: 0.1 }).social, 'solo');
  assert.equal(traits({ ...g0, herd: 0.4 }).social, 'pair');
  assert.equal(traits({ ...g0, herd: 0.9, builder: 0.1 }).social, 'herd');
  assert.equal(traits({ ...g0, herd: 0.9, builder: 0.7 }).social, 'colony');
  assert.equal(traits({ ...g0, herd: 1, builder: 0 }).group, 8);
});

test('冬の効き方：ねむると冬に減りにくい（出生は少し少ない）・渡るのはおだやかなとなりがある時だけ効く', () => {
  const g = { ...firstGenome('v8-fx', { temperature: 10, o2ratio: 0.2 }), tempCenter: 15, tempWidth: 20 };
  const reg = { id: 'r1', temperature: -5 }, base = traits(g);
  const stay = winterFx(g, { ...base, winter: 'stay' }, reg, 0.8, 0.7, null);
  const sleep = winterFx(g, { ...base, winter: 'sleep', hibernate: 0.8 }, reg, 0.8, 0.7, null);
  assert.ok(stay.die > 0 && sleep.die < stay.die * 0.5 && sleep.birth < 1);
  const mt = { ...base, winter: 'migrate', roam: 0.9, move: 0.9 };
  const none = winterFx(g, mt, reg, 0.8, 0.7, null), go = winterFx(g, mt, reg, 0.8, 0.7, { id: 'r2', W: 0.05 });
  assert.ok(none.die >= stay.die, '行き先がなければ効かない（旅のコストだけ）');
  assert.ok(go.die < stay.die && go.to === 'r2' && go.out > 0, '行き先があれば減りにくく、数の一部が流れる');
  const warm = winterFx(g, { ...base, winter: 'stay' }, { id: 'r2', temperature: 30 }, 0.2, 0, null);
  assert.equal(warm.die, 0, '冬のない所では、そのままの命は減らない');
});

test('同じ seed・同じ操作なら同じ結果（傾けた星・replay も同じ）', () => {
  const make = () => {
    const s = createUniverse('v8-same');
    for (let i = 0; i < 300; i++) act(s, 'gather');
    step(s); act(s, 'pick', 'rock'); step(s); act(s, 'pick', 'ice'); step(s);
    act(s, 'tilt'); step(s); act(s, 'tilt'); step(s); act(s, 'impact');
    runFor(s, 1500);
    return s;
  };
  const a = make(), b = make();
  assert.ok(a.planet.tilt > 20 && a.planet.cooled);
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  const c = replay('v8-same', a.log, a.tick);
  assert.equal(JSON.stringify(c.lineages), JSON.stringify(a.lineages));
  assert.equal(c.stardust, a.stardust);
});

test('前のセーブ（ルール版7）：系統に決まった値の遺伝子が足され、そのまま続く', () => {
  const old = born('v8-old', 'rock', 20, 1500);
  old.ruleVersion = 7;
  for (const L of old.lineages) { delete L.genome.winter; delete L.genome.roam; delete L.genome.herd; }
  const A = structuredClone(old), B = structuredClone(old);
  step(A); step(B);
  assert.equal(A.ruleVersion, 8);
  for (const L of A.lineages) for (const k of ['winter', 'roam', 'herd']) assert.ok(L.genome[k] >= 0 && L.genome[k] <= 0.3, `${k} ${L.genome[k]}`);
  assert.equal(JSON.stringify(A.lineages), JSON.stringify(B.lineages), '系統ごとに決まった値');
  for (let i = 0; i < 100; i++) step(A, 12);
  assert.deepEqual(checkInvariants(A), []);
  assert.ok(alive(A).length > 0);
});

test('負の数や NaN にならない（とても傾いた星・まとめて進める）', () => {
  for (const [seed, ch] of [['v8-nan-a', 'ice'], ['v8-nan-b', 'mystic']]) {
    const s = born(seed, ch, 80);
    for (let i = 0; i < 300; i++) step(s, 12);
    assert.deepEqual(checkInvariants(s), []);
    const v = view(s);
    for (const g of v.planet.regions) assert.ok(Number.isFinite(g.season) && g.season >= 0 && g.season <= 1);
    for (const L of alive(s)) {
      for (const k of ['winter', 'roam', 'herd']) assert.ok(Number.isFinite(L.genome[k]) && L.genome[k] >= 0 && L.genome[k] <= 1);
      for (const x of Object.values(L.pops)) assert.ok(Number.isFinite(x) && x >= 0);
    }
  }
});

test('傾けた星では、季節の強い地域の方が、赤道よりねむる・渡る命の割合が高い（いくつもの星で）', () => {
  let strong = [0, 0], eq = [0, 0];
  for (let i = 0; i < 4; i++) {
    const s = born(`v8-season-${i}`, ['rock', 'ice', 'mystic'][i % 3], 45);
    for (let j = 0; j < 250; j++) step(s, 12);
    const R = Object.fromEntries(view(s).planet.regions.map((g) => [g.id, g]));
    for (const L of alive(s)) {
      const w = traits(L.genome).winter !== 'stay' ? 1 : 0;
      for (const [r, n] of Object.entries(L.pops)) {
        if (!R[r]) continue;
        if (R[r].season >= 0.45) { strong[0] += n * w; strong[1] += n; } else if (R[r].band === 'e') { eq[0] += n * w; eq[1] += n; }
      }
    }
  }
  assert.ok(strong[1] > 50 && eq[1] > 50, '両方に命がいる');
  assert.ok(strong[0] / strong[1] > eq[0] / eq[1], `季節の強い地域 ${(strong[0] / strong[1]).toFixed(2)}・赤道 ${(eq[0] / eq[1]).toFixed(2)}`);
});

test('星屑：地上に降りたあとは、引力がなくても自然にたまる（生まれかけの間はたまらない）', () => {
  const s = born('v8-dust');
  assert.equal(s.collectors, 0);
  const a = s.stardust;
  for (let i = 0; i < 10; i++) step(s);
  assert.ok(Math.abs(s.stardust - a - 4) < 1e-9, `${a} → ${s.stardust}`);
  const f = createUniverse('v8-dust-f');
  for (let i = 0; i < 300; i++) act(f, 'gather');
  step(f); act(f, 'pick', 'rock'); step(f); act(f, 'pick', 'rock'); step(f);
  const b = f.stardust;
  for (let i = 0; i < 10; i++) step(f);
  assert.equal(f.stardust, b, '生まれかけの間は今のまま');
  runFor(f, COEF.formTicks + 5);
  const c = f.stardust;
  step(f);
  assert.ok(f.planet.cooled && f.stardust > c);
});
