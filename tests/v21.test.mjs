// ルール版21（12/14 しょーくん「生命の多様性」の③「タコもカメもヤドカリもたくさん！」）：新しい体型（クラゲ・カタツムリ・多足・ヒトデ・タコ・カメ・ヤドカリ）と 星ごとの体型のくせ
//   見た目だけ（dna.form21・しくみの体は もとの体型のまま＝traits・見た目が合っていく は前と同じ）・進化でだけ出る・もとの体型が合う子だけ
//   どのこま・動きでも 絵はこわれない・見た目の変わり方は この絵でも見える（tests/v11-view も）・得意技・ホログラム・AIのことば
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createUniverse, act, step } from '../src/sim/world.js';
import { RULE_VERSION } from '../src/sim/params.js';
import { traits, adaptRoom, adaptGenome, ADAPT_KINDS, ADAPT_SEEN, withGenes } from '../src/sim/genome.js';
import { partsFromDna, syncDevs } from '../src/sim/body.js';
import { formsBias, formChild, formFit } from '../src/sim/forms.js';
import { randomDNA, drawCreature, inspect, plainDna, formOf, FORMS, FORM_BASE, FRAMES, GROUND, isGrounded, motionOf, MOTIONS } from '../src/art/creature.js';
import { makeRng } from '../src/core/rng.js';
import { rootName, nameText } from '../src/sim/naming.js';
import { newBodyLine, fontOK, NEW_PLANS, PLAN_TL } from '../src/view/assistant.js';
import { NEWBODY_SAY } from '../src/view/talk-lines.js';
import { FORM_INFO } from '../src/view/creature-info.js';
import { movesOf } from '../src/view/land/moves.js';

test('ルール版は21 から（名前とホログラムの言葉は v22.test.mjs）', () => assert.ok(RULE_VERSION >= 21));

const LEGLESS = ['blob', 'floater', 'plantoid', 'crystal', 'serpent', 'fish'];
const P = (t, o = {}) => ({ t, n: 1, s: 0.7, at: { leg: 'under', horn: 'head', spike: 'top', wing: 'back', tentacle: 'under', plate: 'top', lamp: 'head', neck: 'front', beak: 'head', eye: 'head' }[t] || 'mid', sym: ['leg', 'wing', 'fin', 'arm', 'tentacle'].includes(t) ? 1 : 0, ...o });
const make = (form, seed, extra = [], o = {}, base = null) => {
  const b = base || FORM_BASE[form][0], d0 = { ...randomDNA(seed), bodyPlan: b, form21: form, ...o };
  d0.legDev = LEGLESS.includes(b) ? 0 : Math.max(0.3, d0.legDev);
  return syncDevs({ ...d0, parts: [...partsFromDna(d0), ...extra] });
};
const pix = (d, f = 0, m = null) => JSON.stringify(drawCreature(d, f, m).pixels);
const diff = (a, b) => { let n = 0; a.pixels.forEach((row, y) => row.forEach((v, x) => { if (v !== b.pixels[y][x]) n++; })); return n; };

test('7つの体型・もとの体型が合う時だけ その絵（合わない・ない時は 前と同じ絵）・plainDna は のぞく', () => {
  assert.deepEqual(FORMS, ['jelly', 'snail', 'myriapod', 'starfish', 'octopus', 'turtle', 'hermit']);
  for (const f of FORMS) for (const b of FORM_BASE[f]) assert.equal(formOf({ bodyPlan: b, form21: f }), f);
  assert.equal(formOf({ bodyPlan: 'biped', form21: 'turtle' }), null);
  for (let i = 0; i < 40; i++) {
    const d = withGenes({ dna: randomDNA(`v21-old-${i}`) }).dna, wrong = FORMS.find((f) => !FORM_BASE[f].includes(d.bodyPlan));
    for (let fr = 0; fr < FRAMES; fr++) for (const m of [null, 'swim', 'hide']) assert.equal(pix({ ...d, form21: wrong }, fr, m), pix(d, fr, m), `${d.bodyPlan} ${wrong}`);
    assert.equal(plainDna({ ...d, form21: 'snail' }).form21, undefined);
  }
});

test('どの体型・こま・動きでも 絵はこわれない（島は1つ・枠で切れない・接地する体型の足もとは地面）', () => {
  const extras = [[], [P('shell', { s: 0.9 })], [P('fin', { s: 0.9 })], [P('horn')], [P('spike', { n: 3 })], [P('leg', { n: 3, s: 0.8 })], [P('tentacle', { n: 4 })], [P('arm', { s: 0.9 })], [P('wing', { s: 0.9 })], [P('neck', { s: 0.9 })], [P('lamp'), P('plate', { n: 2 })], [P('eye', { n: 3 }), P('beak')]];
  for (const form of FORMS) for (let i = 0; i < 48; i++) {
    const base = FORM_BASE[form][i % FORM_BASE[form].length], d = make(form, `v21-${form}-${i}`, extras[i % extras.length], i % 5 === 0 ? { headShape: 'flat', bodyW: i % 2, bodyH: (i >> 1) % 2 } : {}, base);
    assert.ok(MOTIONS.includes(motionOf(d)), form);
    for (const m of [null, 'swim', 'hide']) for (let f = 0; f < FRAMES; f++) {
      const r = inspect(drawCreature(d, f, m).pixels);
      assert.ok(r.ok, `${form}(${base}) ${i} ${m} こま${f} ${JSON.stringify(r)}`);
      if (m !== 'swim' && isGrounded(d)) assert.equal(r.feet, GROUND, `${form} ${i} ${m} こま${f} 足もと`);
    }
  }
  assert.ok(!isGrounded(make('jelly', 'j')), 'クラゲは 浮く体');
  for (const form of ['snail', 'turtle', 'hermit', 'myriapod']) { const d = make(form, `hide-${form}`); assert.ok(diff(drawCreature(d, 0), drawCreature(d, 0, 'hide')) >= 20, `${form}：かくれる こまは ちがう`); }
});

test('新しい体型は しくみの働きに入らない（traits・見た目が合っていく余地は同じ）', () => {
  for (const form of FORMS) for (let i = 0; i < 4; i++) {
    const d = make(form, `v21-tr-${form}-${i}`), g = { dna: { ...d, form21: undefined }, tempCenter: 15, tempWidth: 20, birthRate: 0.1, brainPotential: 0.2, cooperation: 0.2, symbiosis: 0.2, mutationRate: 0.05, respiration: 'oxygen', meat: 0.2, toxin: 0, photo: 0, parasite: 0.2, builder: 0.1, decomp: 0 };
    delete g.dna.form21;
    const h = { ...g, dna: d };
    assert.deepEqual(traits(h), traits(g));
    for (const kind of ADAPT_KINDS) assert.equal(adaptRoom(h, kind), adaptRoom(g, kind), `${form} ${kind}`);
  }
});

test('見た目の変わり方は 新しい体型の絵でも見える（殻・ヒレ・角・とげ・脚・首）', () => {
  let checked = 0;
  for (const form of FORMS) for (let i = 0; i < 6; i++) {
    const base = FORM_BASE[form][i % FORM_BASE[form].length], g = withGenes({ dna: make(form, `v21-ad-${form}-${i}`, [], {}, base), tempCenter: 15, tempWidth: 20, birthRate: 0.1, brainPotential: 0.2, cooperation: 0.2, symbiosis: 0.2, mutationRate: 0.05, respiration: 'oxygen' });
    for (const kind of ['shell', 'fins', 'horns', 'spikes', 'legs', 'neck', 'frill', 'plates']) {
      if (!adaptRoom(g, kind)) continue;
      const d = diff(drawCreature(g.dna, 0), drawCreature(adaptGenome(g, kind).dna, 0));
      assert.ok(d >= ADAPT_SEEN, `${form}(${base}) ${kind}：ちがうドット ${d}`); checked++;
    }
  }
  assert.ok(checked >= 40, `${checked} 回`);
});

test('星のくせ：同じ星なら同じ・目じるしの体型は2〜3こ', () => {
  const keys = Array.from({ length: 30 }, (_, i) => `star-${i}`), seen = new Set();
  for (const k of keys) {
    const b = formsBias(k), n = FORMS.filter((f) => b[f]).length;
    assert.ok(n >= 2 && n <= 3, `${k} ${n}`);
    assert.deepEqual(formsBias(k), b);
    seen.add(FORMS.filter((f) => b[f]).join(','));
  }
  assert.ok(seen.size >= 10, `星ごとに ちがう ${seen.size}`);
});

test('子の体型：はじめの命には つかない・もとの体型が合う子だけ・目じるしの星では よく出る・親の体型を受けつぐ', () => {
  const blob = make('snail', 'kid', [P('shell', { s: 0.8 })]); delete blob.form21;
  for (let i = 0; i < 50; i++) assert.equal(formChild(blob, { root: true, bias: null, r: makeRng('t21', i) }).form21, undefined, 'はじめの命');
  const biped = { ...randomDNA('bp'), bodyPlan: 'biped' };
  for (let i = 0; i < 200; i++) assert.equal(formChild(biped, { bias: Object.fromEntries(FORMS.map((f) => [f, true])), r: makeRng('t21b', i) }).form21, undefined, '合う体型がない');
  const fav = { snail: true }, cnt = (bias) => { let n = 0; for (let i = 0; i < 600; i++) if (formChild(blob, { bias, r: makeRng('t21c', i) }).form21 === 'snail') n++; return n; };
  const a = cnt(fav), b = cnt({});
  assert.ok(a > 150 && b < 40 && b > 0, `目じるし ${a}・ほか ${b}`);
  const kid = { ...blob, form21: 'snail' }; let keep = 0;
  for (let i = 0; i < 400; i++) if (formChild(kid, { bias: {}, r: makeRng('t21d', i) }).form21 === 'snail') keep++;
  assert.ok(keep > 300, `受けつぐ ${keep}`);
  assert.ok(formFit('snail', blob) > formFit('snail', { ...blob, parts: blob.parts.filter((x) => x.t !== 'shell') }), '殻のある子ほど カタツムリに');
  const r1 = formChild(blob, { bias: fav, r: makeRng('same', 1) }), r2 = formChild(blob, { bias: fav, r: makeRng('same', 1) });
  assert.deepEqual(r1, r2, '同じ乱数なら同じ');
});

test('星の上で：新しい体型は 進化で出る（はじめの命は もとの体型）・名前も その体型', () => {
  let forms = 0, root = 0;
  for (const seed of ['v21w-a', 'v21w-b', 'v21w-c']) {
    const s = createUniverse(seed); for (let j = 0; j < 80; j++) act(s, 'gather'); step(s); act(s, 'form', 'rock'); step(s);
    for (let i = 0; i < 3000; i++) { step(s); for (const L of s.lineages) if (!L.parentId && !L.seenRoot) { L.seenRoot = 1; root++; assert.equal(L.genome.dna.form21, undefined, 'はじめの命'); } }
    for (const L of s.lineages) {
      const fm = formOf(L.genome.dna);
      if (L.genome.dna.form21) assert.ok(fm, `${L.id} もとの体型が合う`);
      if (fm) forms++;
    }
  }
  assert.ok(root >= 3 && forms >= 3, `はじめの命 ${root}・新しい体型 ${forms}`);
  const STEM = { jelly: 'クラゲ', snail: 'マイマイ', starfish: 'ヒトデ', octopus: 'ダコ', turtle: 'ガメ', hermit: 'ヤドカリ' };
  for (const [form, stem] of Object.entries(STEM)) { const g = withGenes({ dna: make(form, `nm-${form}`), tempCenter: 15, tempWidth: 20, birthRate: 0.1, brainPotential: 0.2, cooperation: 0.2, symbiosis: 0.2, mutationRate: 0.05, respiration: 'oxygen' }); assert.ok(nameText(rootName(g, { r1: 10 })).endsWith(stem) || nameText(rootName(g, { r1: 10 })).includes(stem), `${form} ${nameText(rootName(g, { r1: 10 }))}`); }
});

test('AIのことば・年表・ホログラム・得意技：どの新しい体型にも（数字なし・フォントの字だけ）', () => {
  for (const f of FORMS) {
    assert.ok(NEW_PLANS.has(f) && PLAN_TL[f] && fontOK(PLAN_TL[f]), `年表 ${f}`);
    assert.ok(NEWBODY_SAY[f]?.length >= 3, `ことば ${f}`);
    const line = newBodyLine({ name: 'ツノカラムシ', dna: make(f, `say-${f}`) });
    assert.ok(line && line.includes('ツノカラムシ') && fontOK(line) && !/[0-9]/.test(line), `${f}：${line}`);
    const info = FORM_INFO[f]({ bodyW: 0.7 }, {}, 'r1');
    assert.ok(info && fontOK(info.replace(/​/g, '')) && !/[0-9]/.test(info), `ホログラム ${f}：${info}`);
    assert.ok(movesOf({ bodyPlan: FORM_BASE[f][0] }, {}, { form: f }).length >= 1, `得意技 ${f}`);
  }
  assert.equal(newBodyLine({ name: 'ムシ', dna: { bodyPlan: 'blob' } }), null, 'もとの体型は言わない');
  assert.deepEqual(movesOf({ bodyPlan: 'quad' }, {}, { form: 'turtle' }), ['hide', 'stretch']);
  assert.deepEqual(movesOf({ bodyPlan: 'quad' }, {}), ['wag', 'stretch'], 'ふつうの四足は 前と同じ');
});
