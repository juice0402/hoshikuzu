// ルール版11（12/10）：見える変化の脈・見た目が環境に合っていく・くらしの変化・町の行く先（うつる・もぐる・しずかな村・うけつぐ）・気候に合わせた家
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createUniverse, act, step, view, checkInvariants, colonyOf, derive } from '../src/sim/world.js';
import { COEF, RULE_VERSION } from '../src/sim/params.js';
import { adaptGenome, adaptRoom, ADAPT_KINDS, traits, withGenes } from '../src/sim/genome.js';
import { visSig, shownLineages, adaptLineage } from '../src/sim/pulse.js';
import { climOf } from '../src/sim/civ.js';
import { eventText } from '../src/sim/events.js';

const born = (seed, choice = 'rock') => { const s = createUniverse(seed); for (let i = 0; i < 300; i++) act(s, 'gather'); step(s); act(s, 'form', choice); step(s); return s; };
const lifeStar = (() => { const s = born('v11-life'); for (let i = 0; i < 250; i++) step(s, 12); return s; })();
const civStar = (() => {
  for (const seed of ['v11a', 'v11b', 'v11c', 'v11d', 'v11e', 'v11f']) {
    const s = born(seed, 'ice');
    for (let i = 0; i < 3000 && !s.civs.some((c) => c.state === 'alive'); i++) step(s, 12);
    if (s.civs.some((c) => c.state === 'alive')) return s;
  }
  throw new Error('町のある星が見つからない');
})();
const alive = (s) => s.lineages.filter((L) => !L.extinct);
const W = (s) => { const p = s.planet, g = p.regions.find((x) => x.id === colonyOf(p).region); return { id: g.id, kind: g.kind || (g.ocean ? 'sea' : 'land'), band: g.band || null }; };

test('ルール版は11より新しい', () => assert.ok(RULE_VERSION >= 11)); // 12/10 ルール版12

test('見た目が環境に合っていく：向きどおりに変わり、系統の id と名前はそのまま・ad がふえる', () => {
  const s = structuredClone(lifeStar), L = alive(s)[0], g0 = withGenes(L.genome), id = L.id, name = L.name;
  const d0 = g0.dna, part = (g, t) => (g.dna.parts || []).filter((x) => x.t === t).reduce((a, x) => a + x.n + x.s / 2, 0); // 12/12：大きさ1をこえて数がふえる時（0.96×1 → 0.85×2）も ふえたと数える（前の s×10＋n は へったと数えた）
  const want = {
    big: (g) => g.dna.bodyW >= d0.bodyW && (g.dna.grow || 0) > (d0.grow || 0), slim: (g) => g.dna.bodyW <= d0.bodyW && (g.dna.grow || 0) < (d0.grow || 0),
    pale: (g) => g.dna.light >= d0.light && g.dna.sat <= d0.sat, bright: (g) => g.dna.sat >= d0.sat, camo: (g) => g.dna.sat <= d0.sat,
    frill: (g) => part(g, 'frill') > part(g0, 'frill'), shell: (g) => part(g, 'shell') > part(g0, 'shell'), spikes: (g) => part(g, 'spike') > part(g0, 'spike'),
    horns: (g) => part(g, 'horn') > part(g0, 'horn'), eyes: (g) => part(g, 'eye') > part(g0, 'eye'), fins: (g) => part(g, 'fin') > part(g0, 'fin'), legs: (g) => part(g, 'leg') > part(g0, 'leg'),
    neck: (g) => part(g, 'neck') > part(g0, 'neck'), beak: (g) => part(g, 'beak') > part(g0, 'beak'), // ルール版13
    plates: (g) => part(g, 'plate') > part(g0, 'plate'), lamp: (g) => part(g, 'lamp') > part(g0, 'lamp'), // ルール版14
    soot: (g) => g.dna.light <= d0.light && g.dna.sootN === (d0.sootN || 0) + 1, fair: (g) => g.dna.light >= d0.light && g.dna.sootN === (d0.sootN || 0) - 1, // ルール版18
  };
  for (const k of ADAPT_KINDS) { const g = adaptGenome(g0, k); assert.ok(want[k](g), k); assert.equal(g.dna.ad, (d0.ad || 0) + 1, k); assert.equal(g.dna.seed, d0.seed, '絵の seed はそのまま'); }
  const reg = s.planet.regions[0];
  adaptLineage(s, L, reg, 'shell', true);
  assert.equal(L.id, id); assert.equal(L.name, name);
  const ev = s.events.at(-1);
  assert.equal(ev.type, 'adapt'); assert.equal(ev.tags.kind, 'shell'); assert.ok(!/\d/.test(eventText(ev).replace(/系統 \S+/, '')), eventText(ev));
  assert.equal(view(s).lineages.find((l) => l.id === id).adapt.kind, 'shell');
});

test('見える変化の脈：命の星でも、窓の景色が 10分より長く変わらないことは ほぼない（ふつうの速さで1時間半）', () => {
  for (const seed of ['v11-p0', 'v11-p1']) {
    const s = born(seed, seed.endsWith('0') ? 'rock' : 'ice');
    for (let i = 0; i < 250; i++) step(s, 12);
    let last = s.tick, max = 0;
    for (let i = 0; i < 5400; i++) { step(s); if (s.vis && s.vis.at === s.tick) { max = Math.max(max, s.tick - last); last = s.tick; } }
    max = Math.max(max, s.tick - last);
    assert.ok(max <= 900, `${seed}：いちばん長い ${(max / 60).toFixed(1)} 分`);
    assert.deepEqual(checkInvariants(s), []);
  }
});

test('脈は決まった時間ではなく、しずかな時間がのびるほど起きやすい（pulseStart の前は起きない）・同じ seed なら同じ', () => {
  const run = () => { const s = structuredClone(lifeStar); for (let i = 0; i < 1800; i++) step(s); return s; };
  const a = run(), b = run();
  assert.equal(JSON.stringify(a.vis), JSON.stringify(b.vis));
  assert.equal(JSON.stringify(a.lineages.map((L) => L.genome)), JSON.stringify(b.lineages.map((L) => L.genome)));
  const s = structuredClone(lifeStar); const sig = visSig(s, s.planet, W(s)); s.vis = { sig, at: s.tick, n: 0 };
  const old = COEF.pulseRate; COEF.pulseRate = 1;
  try { for (let i = 0; i < COEF.pulseStart - 5; i++) { step(s); if (s.vis.sig !== sig) break; } } finally { COEF.pulseRate = old; }
  assert.equal(s.vis.n, 0, 'pulseStart の前は脈がない');
});

test('窓に出ている系統は多い3つ（窓の地域とそのとなりの数から）', () => {
  const s = structuredClone(lifeStar), sh = shownLineages(s, W(s));
  assert.ok(sh.length >= 1 && sh.length <= 3);
  for (const L of sh) assert.ok(!L.extinct);
});

test('気候に合わせた家：暑い・寒い・しめった・かわいた・おだやか（境い目では前の物を少し長く）', () => {
  assert.equal(climOf({ temperature: 35 }, 0.5), 'hot');
  assert.equal(climOf({ temperature: -10 }, 0.5), 'cold');
  assert.equal(climOf({ temperature: 15 }, 0.9), 'wet');
  assert.equal(climOf({ temperature: 15 }, 0.1), 'dry');
  assert.equal(climOf({ temperature: 15, ocean: true }, 0.1), 'mild', '海の町は かわかない');
  assert.equal(climOf({ temperature: 15 }, 0.5), 'mild');
  assert.equal(climOf({ temperature: COEF.climHot - 1 }, 0.5, 'hot'), 'hot', '暑い家は少し下がっても そのまま');
  assert.equal(climOf({ temperature: COEF.climHot + 1 }, 0.5, 'mild'), 'mild');
  const s = structuredClone(civStar), c = s.civs.find((x) => x.state === 'alive');
  c.clim = 'mild';
  const hold = () => { for (const g of s.planet.regions) if (g.id === c.home) g.temperature = 40; };
  let ev = null;
  for (let i = 0; i < COEF.climHold + 40 && !ev; i++) { s.planet.heatBias = 60; step(s); hold(); ev = s.events.find((e) => e.type === 'restyle' && e.target === c.id); if (c.state !== 'alive') break; }
  if (c.state === 'alive') { assert.ok(ev, '建てかえのできごと'); assert.equal(c.clim, 'hot'); assert.equal(ev.tags.to, 'hot'); }
});

test('町の行く先：系統がいなくなっても子がうけつぐ／ほかの地域に多ければ うつる／気温が合わなければ もぐる／残りは しずかな村 → 数がもどると にぎわう', () => {
  // うけつぐ
  { const s = structuredClone(civStar), c = s.civs.find((x) => x.state === 'alive'), L = s.lineages.find((x) => x.id === c.lineageId);
    const kid = alive(s).find((x) => x !== L && (x.pops[c.home] || 0) >= 10) || alive(s).find((x) => x !== L);
    kid.parentId = L.id; kid.pops[c.home] = Math.max(kid.pops[c.home] || 0, 40); L.extinct = s.tick;
    step(s);
    assert.ok(s.events.some((e) => e.type === 'inherit' && e.target === c.id), 'うけついだ');
    assert.equal(c.state, 'alive'); assert.notEqual(c.lineageId, L.id); }
  // うつる
  { const s = structuredClone(civStar), c = s.civs.find((x) => x.state === 'alive'), L = s.lineages.find((x) => x.id === c.lineageId);
    const other = s.planet.regions.find((g) => g.id !== c.home && !g.ocean) || s.planet.regions.find((g) => g.id !== c.home);
    for (const k of Object.keys(L.pops)) L.pops[k] = 1; L.pops[other.id] = 120; c.low = COEF.civFade;
    c.moveAt = s.tick + 1 - COEF.civMoveHold; // ルール版15：ほかの地域が多いのが civMoveHold つづいた所（tests/v15）
    step(s);
    assert.equal(c.state, 'alive'); assert.ok(s.events.some((e) => e.type === 'migrate' && e.target === c.id), 'うつった'); assert.equal(c.home, other.id);
    // 数が少ない日がつづいた時（全体は少なく、ほかの地域にだけ多い）：消えずに うつる
    const s2 = structuredClone(civStar), c2 = s2.civs.find((x) => x.state === 'alive'), L2 = s2.lineages.find((x) => x.id === c2.lineageId);
    const o2 = s2.planet.regions.find((g) => g.id !== c2.home && !g.ocean) || s2.planet.regions.find((g) => g.id !== c2.home);
    for (const k of Object.keys(L2.pops)) L2.pops[k] = 0; L2.pops[c2.home] = 4; L2.pops[o2.id] = 30; // 全体は町がしぼむくらい少なく、ほかの地域にだけ多い
    const ev = { type: 'migrate' }; c2.low = COEF.civFade;
    const old = COEF.civMoveGap; COEF.civMoveGap = 1e9; // ふだんの移住（いちばん多い地域へ）をとめて、行く先のえらび方だけを見る
    try { step(s2); } finally { COEF.civMoveGap = old; }
    assert.equal(c2.state, 'alive'); assert.ok(s2.events.some((e) => e.type === ev.type && e.target === c2.id && e.tags.fate === 'move'), '消える前に うつった'); }
  // しずかな村 → にぎわう
  { const s = structuredClone(civStar), c = s.civs.find((x) => x.state === 'alive'), L = s.lineages.find((x) => x.id === c.lineageId);
    for (const k of Object.keys(L.pops)) L.pops[k] = 0; L.pops[c.home] = 20; c.low = COEF.civFade; c.habitat = 'burrow';
    step(s);
    assert.equal(c.state, 'alive'); assert.ok(c.dormant != null, 'しずかな村'); assert.equal(c.buildings, 1, '家は1けん');
    L.pops[c.home] = 400;
    for (let i = 0; i < COEF.reviveHold + 5 && c.dormant != null; i++) { L.pops[c.home] = 400; L.extinct = null; step(s); }
    assert.equal(c.dormant, null, 'にぎわった'); assert.ok(s.events.some((e) => e.type === 'revive' && e.target === c.id)); }
  // もぐる
  { const s = structuredClone(civStar), c = s.civs.find((x) => x.state === 'alive'), L = s.lineages.find((x) => x.id === c.lineageId), g = s.planet.regions.find((x) => x.id === c.home);
    if (!g.ocean && c.habitat !== 'water' && c.habitat !== 'sky') {
      for (const k of Object.keys(L.pops)) L.pops[k] = 0; L.pops[c.home] = 20; c.low = COEF.civFade; c.habitat = 'land';
      L.genome = { ...L.genome, tempCenter: g.temperature + 60, dna: { ...L.genome.dna, parts: [...(L.genome.dna.parts || []), { t: 'leg', n: 2, s: 0.8, at: 'under', sym: 1 }], bodyPlan: 'quad' } };
      step(s);
      if (c.state === 'alive') assert.equal(c.habitat, 'burrow', 'もぐった');
    } }
  // 文
  for (const type of ['inherit', 'dig', 'dormant', 'revive', 'restyle', 'adapt', 'arrive', 'behave', 'plantGrow']) assert.ok(eventText({ type, target: 'C1', tags: { kind: 'big', to: 'hot', how: 'sleep' } }) !== type, type);
});

test('前のセーブ（ルール版10）は そのまま続く（脈と気候の家がはじまる）', () => {
  const s = structuredClone(civStar); s.ruleVersion = 10; delete s.vis; for (const c of s.civs) delete c.clim;
  for (let i = 0; i < 30; i++) step(s);
  assert.equal(s.ruleVersion, RULE_VERSION); assert.ok(s.vis); assert.deepEqual(checkInvariants(s), []);
  assert.ok(s.civs.filter((c) => c.state === 'alive').every((c) => c.clim), '町に気候の家');
});

test('見た目の変わり方は、絵で見えるものだけ（adaptRoom）', () => {
  const s = structuredClone(lifeStar);
  for (const L of alive(s).slice(0, 6)) {
    const g = withGenes(L.genome), ks = ADAPT_KINDS.filter((k) => adaptRoom(g, k));
    assert.ok(ks.length >= 4, `${g.dna.bodyPlan} ${ks}`);
    if (['blob', 'floater', 'plantoid', 'crystal'].includes(g.dna.bodyPlan)) assert.ok(!ks.includes('legs'), '脚のない体に脚はのびない');
    assert.ok(traits(adaptGenome(g, ks[0])) !== traits(g));
  }
  assert.ok(derive(s.planet));
});
