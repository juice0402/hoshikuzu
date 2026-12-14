// ルール版20（12/14 しょーくん「生命の多様性」の②）：体の部品（耳・触角・目の数・口・しっぽの先・もよう・たてがみ）と 星ごとの部品のくせ・すむ所に少し合う
//   部品は見た目だけ（しくみの働き・見た目が合っていく は前と同じ）・ないときは前と同じ絵・前のセーブの系統は前の見た目のまま
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createUniverse, act, step, canAct, CHOICES } from '../src/sim/world.js';
import { RULE_VERSION, COEF } from '../src/sim/params.js';
import { traits, adaptRoom, ADAPT_KINDS, withParts } from '../src/sim/genome.js';
import { partsBias, partsChild, PART_GROUPS } from '../src/sim/body-parts.js';
import { randomDNA, drawCreature, inspect, plainDna, ALL_PLANS, FRAMES, GROUND, isGrounded } from '../src/art/creature.js';
import { PART20_KEYS, LOOK20 } from '../src/art/creature-parts3.js';
import { makeRng } from '../src/core/rng.js';

test('ルール版は20 から（③ は v21.test.mjs）', () => assert.ok(RULE_VERSION >= 20));

const dnas = ALL_PLANS.flatMap((p) => [0, 1].map((k) => withParts({ ...randomDNA(`v20-${p}-${k}`), bodyPlan: p })));
const pix = (d, f = 0, m = null, o = null) => JSON.stringify(drawCreature(d, f, m, o).pixels);
const NONE = { earK: 0, earF: 0, antK: 0, antF: 0, eyeN: 0.5, mouK: 0, mouF: 0, tailF: 0, patF: 0, furK: 0 };

test('部品がない・小さい DNA は 前と同じ絵（どの体型・こま・動きでも）・plainDna は部品をのぞく', () => {
  for (const d of dnas) {
    for (let f = 0; f < FRAMES; f++) for (const m of [null, 'swim', 'flap', 'hop']) assert.equal(pix({ ...d, ...NONE }, f, m, { look: true }), pix(d, f, m, { look: true }), `${d.bodyPlan} こま${f} ${m}`);
    const p = plainDna({ ...d, ...NONE, legK: 0.3 });
    for (const k of [...PART20_KEYS, 'legK']) assert.equal(p[k], undefined, k);
    assert.equal(plainDna(d), d, '部品のない DNA はそのまま返す');
  }
});

test('どの部品も 絵に出る（四足とまるい子）・A なじむ と B めだつ で描き方がちがう', () => {
  const q = withParts({ ...randomDNA('v20-quad'), bodyPlan: 'quad', legDev: 0.5, neckDev: 0, tailDev: 0.6, hornDev: 0, eyeDev: 0.5, headShape: 'round', pattern: 'none' });
  const b = withParts({ ...randomDNA('v20-blob'), bodyPlan: 'blob', hornDev: 0, eyeDev: 0.5, pattern: 'none' });
  const keep = LOOK20.bold;
  for (const bold of [0, 1]) {
    LOOK20.bold = bold;
    for (const v of [{ earK: 0.9 }, { mouK: 0.9 }, { furK: 0.9 }, { eyeN: 0 }, { eyeN: 1 }, ...[1, 2, 3, 4, 5].map((f) => ({ tailF: f })), ...[1, 2, 3, 4].map((f) => ({ patF: f }))]) assert.notEqual(pix({ ...q, ...v }), pix(q), `四足 ${JSON.stringify(v)}`);
    for (let f = 0; f < 4; f++) { assert.notEqual(pix({ ...b, antK: 0.9, antF: f }), pix(b), `触角 ${f}`); assert.notEqual(pix({ ...q, earK: 0.9, earF: f }), pix({ ...q, earK: 0.9, earF: (f + 1) % 4 }), `耳の形 ${f}`); }
  }
  LOOK20.bold = 0; const a = pix({ ...q, earK: 0.9, patF: 1 }); LOOK20.bold = 1;
  assert.notEqual(a, pix({ ...q, earK: 0.9, patF: 1 }));
  LOOK20.bold = keep;
});

test('どんな部品でも 絵はこわれない（島は1つ・枠で切れない・足もとは地面）', () => {
  const r = makeRng('v20-ex'), keep = LOOK20.bold;
  for (const bold of [0, 1]) {
    LOOK20.bold = bold;
    for (const d0 of dnas) for (let v = 0; v < 3; v++) {
      const d = { ...d0, earK: r.next(), earF: r.int(0, 3), antK: r.next(), antF: r.int(0, 3), eyeN: r.next(), mouK: r.next(), mouF: r.int(0, 3), tailF: r.int(0, 5), patF: r.int(0, 4), furK: r.next() };
      for (let f = 0; f < FRAMES; f++) {
        const ok0 = inspect(drawCreature(d0, f).pixels), x = inspect(drawCreature(d, f).pixels);
        if (!ok0.ok) continue;
        assert.ok(x.ok, `${d.bodyPlan} こま${f} islands=${x.islands} clipped=${x.clipped}`);
        if (isGrounded(d)) assert.equal(x.feet, GROUND, `${d.bodyPlan} こま${f} 足もと`);
      }
    }
  }
  LOOK20.bold = keep;
});

test('部品は しくみの働きに入らない（traits・見た目が合っていく余地は同じ）', () => {
  for (const d of dnas.slice(0, 18)) {
    const g = { dna: d, tempCenter: 15, tempWidth: 20, birthRate: 0.1, brainPotential: 0.2, cooperation: 0.2, symbiosis: 0.2, mutationRate: 0.05, respiration: 'oxygen', meat: 0.2, toxin: 0, photo: 0, parasite: 0.2, builder: 0.1, decomp: 0 };
    const h = { ...g, dna: { ...d, earK: 1, earF: 3, antK: 1, antF: 2, eyeN: 1, mouK: 1, mouF: 0, tailF: 4, patF: 2, furK: 1 } };
    assert.deepEqual(traits(h), traits(g));
    for (const kind of ADAPT_KINDS) assert.equal(adaptRoom(h, kind), adaptRoom(g, kind), `${d.bodyPlan} ${kind}`);
  }
});

test('星のくせ：同じ星なら同じ・星がちがえば たいてい ちがう・目じるしは2〜3こ（① の くせとは別）', () => {
  assert.deepEqual(partsBias('a:ミリカ'), partsBias('a:ミリカ'));
  let diff = 0;
  for (let i = 0; i < 20; i++) {
    const b = partsBias(`s${i}:ホシ`), sig = PART_GROUPS.filter((g) => b[g].sig);
    assert.ok(sig.length >= 2 && sig.length <= 3, `${i} ${sig}`);
    for (const g of PART_GROUPS) assert.ok(b[g].k >= 0 && b[g].k <= 1);
    if (JSON.stringify(b) !== JSON.stringify(partsBias(`s${i + 1}:ホシ`))) diff++;
  }
  assert.ok(diff >= 18);
});

test('子は 親から 星のくせへ よる・すむ所に少し合う（寒い子は たてがみ・暑い子は 大きい耳）・同じ乱数なら同じ', () => {
  const bias = partsBias('v20:ノノ'), S = { ...COEF.parts, jump: 0 };
  let d = partsChild({ bodyPlan: 'quad' }, { root: true, bias, r: makeRng('v20-root'), S });
  for (const g of ['ear', 'ant', 'mouth', 'fur']) { const k = { ear: 'earK', ant: 'antK', mouth: 'mouK', fur: 'furK' }[g]; assert.ok(Math.abs(d[k] - bias[g].k) <= S.start + 0.01, `はじめの命 ${g}`); }
  d = { ...d, earK: 1 - bias.ear.k, furK: 1 - bias.fur.k };
  for (let i = 0; i < 40; i++) d = partsChild(d, { bias, r: makeRng('v20-gen', i), S });
  assert.ok(Math.abs(d.earK - bias.ear.k) < 0.1 && Math.abs(d.furK - bias.fur.k) < 0.1, `${d.earK} ${d.furK}`);
  const gen = (tc) => ({ dna: { bodyPlan: 'quad' }, tempCenter: tc, meat: 0.2 }), T = { aquatic: 0, meat: 0.2, size: 0.5 };
  let cold = { bodyPlan: 'quad' }, hot = { bodyPlan: 'quad' };
  for (let i = 0; i < 30; i++) { cold = partsChild(cold, { bias, r: makeRng('v20-env', i), S, genome: gen(-15), t: T }); hot = partsChild(hot, { bias, r: makeRng('v20-env', i), S, genome: gen(38), t: T }); }
  assert.ok(cold.furK > hot.furK + 0.1 && hot.earK > cold.earK + 0.1, `毛 ${cold.furK}/${hot.furK} 耳 ${cold.earK}/${hot.earK}`);
  assert.deepEqual(partsChild({ earK: 0.2 }, { bias, r: makeRng('v20-same') }), partsChild({ earK: 0.2 }, { bias, r: makeRng('v20-same') }));
});

const born = (seed) => {
  const s = createUniverse(seed), r = makeRng('bal-born', seed);
  while (!canAct(s, 'pick')) { act(s, 'gather'); step(s); }
  for (let j = 0; j < 60; j++) act(s, 'gather');
  step(s); act(s, 'pick', r.pick(CHOICES)); step(s); act(s, 'pick', r.pick(CHOICES)); step(s);
  return s;
};
test('星の上で：新しい系統は 部品をもつ・前のセーブの系統（部品なし）は そのまま', () => {
  const s = born('v20-world');
  for (let i = 0; i < 2500 && s.lineages.length < 6; i++) step(s);
  assert.ok(s.lineages.length >= 2, '系統ができる');
  for (const L of s.lineages) for (const k of PART20_KEYS) assert.equal(typeof L.genome.dna[k], 'number', `${L.id} ${k}`);
  const old = s.lineages.find((L) => !L.extinct) || s.lineages[0];
  for (const k of PART20_KEYS) delete old.genome.dna[k];
  for (let i = 0; i < 200; i++) step(s);
  for (const k of PART20_KEYS) assert.equal(old.genome.dna[k], undefined, '前の系統の見た目は変えない');
});
