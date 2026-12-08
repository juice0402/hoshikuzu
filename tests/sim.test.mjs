import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createUniverse, act, step, runFor, replay, checkInvariants, view, catchUp, total, derive } from '../src/sim/world.js';
import { firstGenome, withParts } from '../src/sim/genome.js';

// 星屑を集めて惑星をつくるところまで
function born(seed, choice = 'ice') {
  const s = createUniverse(seed);
  for (let i = 0; i < 160; i++) { act(s, 'gather'); step(s); }
  assert.ok(act(s, 'form', choice));
  step(s);
  return s;
}
const meanCenter = (s) => {
  const v = view(s);
  const n = v.lineages.reduce((a, l) => a + l.pop, 0);
  return v.lineages.reduce((a, l) => a + l.genome.tempCenter * l.pop, 0) / Math.max(n, 1);
};
const pop = (s) => view(s).lineages.reduce((a, l) => a + l.pop, 0);

test('同じ seed・同じ操作の列なら同じ世界（操作の記録から作りなおしても同じ）', () => {
  const a = born('rep');
  for (let i = 0; i < 1500; i++) { if (i % 97 === 0) { a.stardust += 100; act(a, i % 2 ? 'warm' : 'rain'); } step(a); }
  const b = born('rep');
  for (let i = 0; i < 1500; i++) { if (i % 97 === 0) { b.stardust += 100; act(b, i % 2 ? 'warm' : 'rain'); } step(b); }
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  const c = replay('x9', [...Array(160)].map((_, i) => ({ t: i, type: 'gather' })).concat([{ t: 160, type: 'form', arg: 'rock' }]), 900);
  const d = replay('x9', [...Array(160)].map((_, i) => ({ t: i, type: 'gather' })).concat([{ t: 160, type: 'form', arg: 'rock' }]), 900);
  assert.equal(JSON.stringify(c), JSON.stringify(d));
});

test('えらんだ材料で惑星が変わる・seed がちがえば別の世界', () => {
  const ice = view(born('s1', 'ice')).planet, rock = view(born('s1', 'rock')).planet, mys = view(born('s1', 'mystic')).planet;
  assert.ok(ice.liquidCover > rock.liquidCover);
  assert.ok(mys.gravity < rock.gravity && mys.floatMineral > rock.floatMineral);
  const x = born('s2', 'ice'), y = born('s3', 'ice');
  runFor(x, 1500); runFor(y, 1500);
  assert.notEqual(JSON.stringify(view(x).lineages.map((l) => l.dna)), JSON.stringify(view(y).lineages.map((l) => l.dna)));
});

test('極端な操作と長い放置でも、マイナス・無限大・NaN にならない', () => {
  for (const choice of ['ice', 'rock', 'mystic']) {
    const s = born(`ext-${choice}`, choice);
    s.stardust = 1e7;
    for (let i = 0; i < 4000; i++) {
      if (i < 400) act(s, 'warm');
      else if (i < 900) act(s, 'cool');
      else if (i % 3 === 0) act(s, i % 2 ? 'rain' : 'enrich');
      step(s);
      if (i % 500 === 0) assert.deepEqual(checkInvariants(s), [], `${choice} t${s.tick}`);
    }
    assert.deepEqual(checkInvariants(s), []);
    assert.ok(s.events.every((e) => e.type !== 'error'), `${choice} で計算の正しなおしが起きた`);
  }
  const s = born('idle');
  assert.equal(catchUp(s, -5000, 1000), 0, '時計がもどっても進めない');
  assert.ok(catchUp(s, 1e12, 1000) <= 86400, '放置の上限（およそ1日）');
});

test('ゆっくり冷やすと寒さに強い系統がふえる・急に冷やすと数が大きくへる', () => {
  const base = born('cold', 'ice');
  runFor(base, 3000);
  assert.ok(pop(base) > 50, '命が育っている');
  const slow = structuredClone(base), fast = structuredClone(base), still = structuredClone(base);
  const c0 = meanCenter(base);
  slow.stardust = fast.stardust = 1e6;
  for (let i = 0; i < 3000; i++) { if (i % 60 === 0) act(slow, 'cool'); step(slow); }
  assert.ok(view(slow).planet.temperature < view(base).planet.temperature - 10, '冷えた');
  assert.ok(meanCenter(slow) < c0 - 3, `寒さに強い系統へ（${c0.toFixed(1)} → ${meanCenter(slow).toFixed(1)}）`);
  for (let i = 0; i < 6; i++) act(fast, 'cool');
  runFor(fast, 60); runFor(still, 60);
  assert.ok(pop(fast) < pop(still) * 0.8, `急変で数がへる（${pop(fast)} / ${pop(still)}）`);
});

test('全滅しても、環境がもどれば命はまた生まれる', () => {
  const s = born('phoenix', 'ice');
  runFor(s, 2000);
  s.stardust = 1e7;
  for (let i = 0; i < 7; i++) act(s, 'warm');
  for (let i = 0; i < 2500 && view(s).lineages.length; i++) { if (i % 20 === 0) act(s, 'warm'); step(s); }
  // ルール版4は極地に逃げこむ系統や光合成する系統が生きのこることがある。残った数を0にして全滅を作る（ためしたいのは再生）
  for (const L of s.lineages) if (!L.extinct) L.pops = {};
  for (let i = 0; i < 10; i++) step(s);
  assert.equal(view(s).lineages.length, 0, '暑さで全滅');
  assert.ok(s.history.some((e) => e.type === 'extinct'), '絶滅の原因が残る');
  for (let i = 0; i < 12; i++) act(s, 'cool');
  for (let i = 0; i < 6000 && !s.history.some((e) => e.type === 'revival'); i++) step(s);
  assert.ok(s.history.some((e) => e.type === 'revival'), '再生');
});

// 文明の決まりは、条件をそろえた系統を置いてためす
function withPeople(seed, choice, gene) {
  const s = born(seed, choice);
  runFor(s, 50);
  const p = s.planet;
  const g = firstGenome('people', { temperature: p.regions[1].temperature, o2ratio: 0 });
  const genome = { ...g, ...gene, dna: withParts({ ...g.dna, ...(gene.dna || {}), parts: undefined }), respiration: 'chemo', brainPotential: 1, cooperation: 1, tempWidth: 60 }; // 器官の値を指定したら部位も合わせる（ルール版6）
  s.lineages.push({ id: 'L900', parentId: null, gen: 0, born: s.tick, extinct: null, genome, pops: { r0: 500, r1: 500, r2: 500, r3: 500 }, low: 0, peak: 0, why: null });
  for (let i = 0; i < 400 && !s.civs.length; i++) step(s);
  return s;
}

test('手が退化しても、共生があれば町ができる（菌の建物）', () => {
  const s = withPeople('symb', 'rock', { symbiosis: 1, dna: { bodyPlan: 'quad', armDev: 0, tentacleDev: 0, legDev: 0.6 } });
  assert.equal(s.civs.length, 1);
  assert.equal(s.civs[0].hands, false);
  assert.equal(s.civs[0].means, 'symbiosis');
  assert.equal(s.civs[0].material, 'fungus');
  const none = withPeople('nohands', 'rock', { symbiosis: 0, dna: { bodyPlan: 'quad', armDev: 0, tentacleDev: 0, legDev: 0.6 } });
  assert.equal(none.civs.length, 0, '操作の手段がなければ町はできない');
});

test('浮く町は「低い重力＋浮遊鉱石＋浮く体か技術」のときだけ', () => {
  const fly = withPeople('fly', 'mystic', { dna: { bodyPlan: 'floater', armDev: 0.8, legDev: 0 } });
  assert.ok(derive(fly.planet).gravity < 0.8);
  for (let i = 0; i < 300; i++) step(fly);
  assert.ok(fly.civs.some((c) => c.floatTech), '浮く町');
  const noMineral = withPeople('fly2', 'mystic', { dna: { bodyPlan: 'floater', armDev: 0.8, legDev: 0 } });
  noMineral.planet.floatMineral = 0;
  for (let i = 0; i < 300; i++) step(noMineral);
  assert.ok(noMineral.civs.every((c) => !c.floatTech), '浮遊鉱石がなければ浮かない');
  const heavy = withPeople('fly3', 'rock', { dna: { bodyPlan: 'biped', armDev: 0.8, legDev: 0.6 } });
  for (let i = 0; i < 300; i++) step(heavy);
  assert.ok(heavy.civs.every((c) => !c.floatTech), '重い星では浮かない');
});

test('町がほろびると遺跡が残り、歴史は消えない', () => {
  const s = withPeople('ruin', 'rock', { dna: { bodyPlan: 'biped', armDev: 0.8, legDev: 0.6 } });
  assert.equal(s.civs.length, 1);
  const L = s.lineages.find((l) => l.id === 'L900');
  for (const k of Object.keys(L.pops)) L.pops[k] = 0;
  for (let i = 0; i < 20; i++) step(s);
  assert.equal(s.civs[0].state, 'ruin');
  assert.ok(s.history.some((e) => e.type === 'ruin') && s.history[0].type === 'planet');
  const saved = JSON.parse(JSON.stringify(s));
  assert.deepEqual(saved.history, s.history, '保存しても歴史が残る');
  assert.equal(total(L), 0);
});

// ---- ルール版2：材料を2つ・ゆらぎ・長い留守のまとめ ----
test('材料を2つえらぶ：1つめでは星にならず、2つめで生まれる。同じ材料2回とまぜた物はちがう星', () => {
  const mk = (a, b) => {
    const s = createUniverse('mix');
    for (let i = 0; i < 160; i++) { act(s, 'gather'); step(s); }
    assert.ok(act(s, 'pick', a)); step(s);
    assert.equal(s.planet, null, '1つめだけでは、まだ生まれない');
    assert.equal(s.firstPick, a);
    assert.ok(act(s, 'pick', b)); step(s);
    return s;
  };
  const pure = mk('ice', 'ice'), mixed = mk('ice', 'rock');
  assert.equal(pure.planet.accent, 'ice');
  assert.equal(mixed.planet.accent, 'rock');
  assert.ok(pure.planet.water > mixed.planet.water, '氷だけの星のほうが水が多い');
  assert.ok(mixed.planet.mass > pure.planet.mass, '岩をまぜると重い');
  assert.equal(mixed.firstPick, null);
});

test('ゆらぎ：命がいるときだけ押せて、しばらく枝分かれがふえ、ゆっくり消える', () => {
  const base = born('flux', 'rock');
  assert.equal(act(base, 'mutate'), false, '命がいない間は押せない');
  runFor(base, 2500);
  assert.ok(view(base).lineages.length > 0, '命がいる');
  const a = structuredClone(base), b = structuredClone(base);
  a.stardust = b.stardust = 1e6;
  for (let i = 0; i < 400; i++) { if (i % 40 === 0) assert.ok(act(a, 'mutate')); step(a); step(b); }
  const splitA = a.nextLineage - base.nextLineage, splitB = b.nextLineage - base.nextLineage; // 新しく分かれた系統の数
  assert.ok(splitA > splitB * 1.15, `枝分かれがふえる（${splitA} > ${splitB}）`); // ルール版5：地域がふえ、もともと枝分かれの多い星なので差は2割ほど
  assert.ok(a.planet.mutagen > 0);
  runFor(a, 3000);
  assert.ok(a.planet.mutagen < 0.05, 'しばらくすると消える');
  assert.deepEqual(checkInvariants(a), []);
});

test('長い留守：まとめて近似しても、1 tick ずつと大きくはちがわない・replay で同じにもどる・上限はおよそ1日', () => {
  const base = born('away', 'rock');
  runFor(base, 1500);
  const exact = structuredClone(base), coarse = structuredClone(base);
  for (let left = 20000; left > 0;) left -= runFor(exact, left);
  assert.equal(catchUp(coarse, 20000 * 1000, 1000), 20000);
  assert.equal(coarse.tick, exact.tick);
  const tv = (s) => view(s).planet.temperature, o2 = (s) => view(s).planet.o2ratio;
  // しくみはわずかな差で行き先が変わる（はじめに1回「冷やす」だけで2万 tick 後の気温が20度ちがうこともある）。
  // だから「同じ値」ではなく「ありうる世界」かを見る：気温と酸素が、その差と同じくらいの幅に入る
  assert.ok(Math.abs(tv(coarse) - tv(exact)) < 25, `気温が近い（${tv(coarse).toFixed(1)} / ${tv(exact).toFixed(1)}）`);
  assert.ok(Math.abs(o2(coarse) - o2(exact)) < 0.3, `酸素が近い（${o2(coarse).toFixed(2)} / ${o2(exact).toFixed(2)}）`);
  assert.equal(view(coarse).lineages.length > 0, view(exact).lineages.length > 0, '命がいるかどうかは同じ');
  assert.deepEqual(checkInvariants(coarse), []);
  const again = replay(coarse.seed, coarse.log, coarse.tick);
  assert.deepEqual(again.planet, coarse.planet, 'まとめた留守も記録から同じにもどせる');
  assert.ok(catchUp(structuredClone(base), 1e12, 1000) <= 86400);
});
