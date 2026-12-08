import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../src/core/rng.js';
import { ROLE } from '../src/art/palette.js';
import { randomDNA, mutate, drawCreature, inspect, isGrounded, FRAMES, GROUND, BODY_PLANS, PART_TYPES, PART_AT, C_ROLE } from '../src/art/creature.js';

// 体の部品（dna.parts）：前のキーで描けない分（脚の数・体の目・2対めの翼・何本もの尾と角・触手の数）と、とげ・甲羅・触角・えり
// 前のキーはシミュレーションと同じ決まりでそろえる（種類ごとのいちばん大きい s・腕は4本以上で armCount 4・頭の目は3つまで）
const KEY = { arm: 'armDev', leg: 'legDev', eye: 'eyeDev', wing: 'wingDev', tail: 'tailDev', tentacle: 'tentacleDev', fin: 'finDev', horn: 'hornDev' };
const total = (parts, t, f = () => true) => parts.filter((p) => p.t === t && f(p)).reduce((n, p) => n + p.n * (1 + p.sym), 0);
function withParts(d, parts) {
  const o = { ...d, parts };
  for (const [t, k] of Object.entries(KEY)) o[k] = Math.max(0, ...parts.filter((p) => p.t === t).map((p) => p.s));
  o.armCount = total(parts, 'arm') >= 4 ? 4 : 2;
  o.eyeCount = Math.min(3, total(parts, 'eye', (p) => p.at === 'head'));
  return o;
}
const plainOf = (o) => { const { parts, ...rest } = o; return rest; };
const legged = (plan) => plan === 'biped' || plan === 'quad';
const baseDna = (seed, bodyPlan) => { const d = { ...randomDNA(seed), bodyPlan }; d.legDev = legged(bodyPlan) ? Math.max(0.3, d.legDev) : 0; return d; };
const diff = (a, b) => { const q = b.pixels.flat(); return a.pixels.flat().filter((v, i) => v !== q[i]).length; };
const eyeSet = (px) => px.flatMap((row, y) => row.map((v, x) => (v === ROLE.EYE ? `${x},${y}` : null)).filter(Boolean));
function randomParts(r) {
  return Array.from({ length: r.int(2, 7) }, () => ({ t: r.pick(PART_TYPES), n: r.int(1, 8), s: Math.round(r.next() * 100) / 100, at: r.pick(PART_AT), sym: r.chance(0.5) ? 1 : 0 }));
}

test('parts がない・空・どれも小さい（0.15 未満）DNA は、いまと同じ絵（色も）', () => {
  for (let i = 0; i < 300; i++) {
    let d = randomDNA(`pt${i}`);
    if (i % 3 === 0) d = mutate(d, 'k', 1);
    const tiny = [{ t: 'spike', n: 3, s: 0.1, at: 'back', sym: 0 }, { t: 'leg', n: 4, s: 0.14, at: 'mid', sym: 1 }];
    for (let f = 0; f < FRAMES; f++) {
      const now = drawCreature(d, f);
      assert.deepEqual(drawCreature({ ...d, parts: undefined }, f), now, `pt${i} こま${f} parts: undefined`);
      assert.deepEqual(drawCreature({ ...d, parts: [] }, f), now, `pt${i} こま${f} parts: []`);
      assert.deepEqual(drawCreature({ ...d, parts: tiny }, f), now, `pt${i} こま${f} 小さい部品`);
    }
  }
});

test('部品の種類ごとに、いくつもの体型で絵が変わる（前のキーだけの絵とくらべて）', () => {
  const P = (t, o = {}) => [{ t, n: 1, s: 0.7, at: 'head', sym: 0, ...o }];
  const CASES = [
    ['脚が6本・8本', P('leg', { n: 3, sym: 1, at: 'under' }), BODY_PLANS],
    ['脚が8本', P('leg', { n: 4, sym: 1, at: 'mid' }), BODY_PLANS],
    ['体の目', P('eye', { n: 2, sym: 1, at: 'mid' }), BODY_PLANS],
    ['頭の目が5つ', P('eye', { n: 5 }), ['biped', 'blob', 'floater', 'plantoid']],
    ['2対めの翼', P('wing', { n: 2, sym: 1, at: 'back' }), ['biped', 'quad', 'blob', 'floater', 'plantoid']],
    ['尾が3本', P('tail', { n: 3, at: 'tail' }), ['quad', 'blob', 'floater']],
    ['触手の数', P('tentacle', { n: 5, at: 'under' }), ['biped', 'quad', 'blob', 'floater', 'plantoid']],
    ['角が3本', P('horn', { n: 3 }), BODY_PLANS],
    ['とげ', P('spike', { n: 2, at: 'back' }), BODY_PLANS],
    ['甲羅', P('shell', { s: 0.8, at: 'back' }), BODY_PLANS],
    ['触角', P('antenna', { sym: 1 }), BODY_PLANS],
    ['えり', P('frill'), BODY_PLANS],
    ['背中の帆', P('frill', { at: 'back' }), ['quad', 'blob', 'floater']],
  ];
  for (const [name, parts, plans] of CASES) for (const plan of plans) {
    let seen = 0;
    const N = 12;
    for (let i = 0; i < N; i++) {
      const o = withParts(baseDna(`vis${i}`, plan), parts), a = drawCreature(o, 0), b = drawCreature(plainOf(o), 0);
      // 目は白い点がふえたか（1つ1〜2ピクセル）・ほかは4ピクセル以上ちがうか
      if (parts[0].t === 'eye' ? eyeSet(a.pixels).length >= eyeSet(b.pixels).length + 2 : diff(a, b) >= 4) seen++;
    }
    assert.ok(seen >= N * 0.75, `${name}：${plan} で ${seen}/${N} 体しか変わらない`);
  }
});

test('200体×部品2〜7こ×4こま：島は1つ・枠で切れない・歩く体型は接地・色のない役わりなし・目は隠れない', () => {
  for (let i = 0; i < 200; i++) {
    const r = makeRng('parts-test', i), plan = BODY_PLANS[i % BODY_PLANS.length];
    const o = withParts(baseDna(`rp${i}`, plan), randomParts(r)), plain = plainOf(o);
    const tag = `rp${i} ${plan} ${JSON.stringify(o.parts)}`;
    for (let f = 0; f < FRAMES; f++) {
      const a = drawCreature(o, f), c = inspect(a.pixels);
      assert.equal(a.pixels.length, 32);
      assert.ok(c.ok, `${tag} こま${f} islands=${c.islands} clipped=${c.clipped}`);
      if (isGrounded(o)) assert.equal(c.feet, GROUND, `${tag} こま${f} の足もと ${c.feet}`);
      for (const row of a.pixels) for (const v of row) if (v) assert.ok(a.palette[v], `${tag} 色のない役わり ${v}`);
      const mine = new Set(eyeSet(a.pixels));
      for (const e of eyeSet(drawCreature(plain, f).pixels)) assert.ok(mine.has(e), `${tag} こま${f} 目 ${e} が隠れた`);
    }
  }
});

test('同じ DNA・同じこまなら同じ絵・parts は書きかえない', () => {
  for (let i = 0; i < 40; i++) {
    const r = makeRng('parts-det', i), parts = randomParts(r), keep = JSON.stringify(parts);
    const o = withParts(baseDna(`det${i}`, BODY_PLANS[i % BODY_PLANS.length]), parts);
    for (let f = 0; f < FRAMES; f++) assert.deepEqual(drawCreature(o, f), drawCreature(JSON.parse(JSON.stringify(o)), f));
    assert.equal(JSON.stringify(parts), keep);
  }
});

test('歩く体型の多い脚は地面につき、こまで交互に上がる・甲羅と奥の差し色は palette にある', () => {
  const runs = (row) => row.reduce((n, v, x) => n + (v && v !== ROLE.OUTLINE && !(row[x - 1] && row[x - 1] !== ROLE.OUTLINE) ? 1 : 0), 0);
  for (const plan of ['biped', 'quad']) {
    let more = 0, step = 0;
    for (let i = 0; i < 12; i++) {
      const o = withParts(baseDna(`leg${i}`, plan), [{ t: 'leg', n: 4, s: 0.6, at: 'mid', sym: 1 }]);
      const a = drawCreature(o, 0).pixels, b = drawCreature(plainOf(o), 0).pixels;
      if (runs(a[GROUND]) > runs(b[GROUND])) more++;
      if (JSON.stringify(drawCreature(o, 1).pixels[GROUND]) !== JSON.stringify(drawCreature(o, 3).pixels[GROUND])) step++;
    }
    assert.ok(more >= 10, `${plan}：脚が地面につかない ${more}/12`);
    assert.ok(step >= 10, `${plan}：脚が交互に上がらない ${step}/12`);
  }
  const o = withParts(baseDna('pal', 'quad'), [{ t: 'shell', n: 1, s: 0.8, at: 'back', sym: 0 }]), { pixels, palette } = drawCreature(o);
  assert.ok(pixels.flat().includes(C_ROLE.SHELL), '甲羅が描かれない');
  assert.ok(palette[C_ROLE.SHELL] && palette[C_ROLE.ACC_D]);
});
