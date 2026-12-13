// ルール版9：時代ごとの操作・連打・あとから来る効き目（しるしと cause）・星の一生（危機・食い止める・崩壊・生まれ変わり・保管庫・遺跡）・コロニーの場所
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createUniverse, act, step, runFor, view, replay, checkInvariants, canAct, eraOf, colonyOf, derive, beginCatchUp, advance } from '../src/sim/world.js';
import { colonySpot } from '../src/sim/geo.js';
import { addEvent } from '../src/sim/events.js';
const addEventFlood = (s) => addEvent(s, 'extinct', 'Lx', { cause: 'temp', peak: 999 }, true);
import { planetLook } from '../src/view/look.js';
import { COEF, RULE_VERSION } from '../src/sim/params.js';

function born(seed, choice = 'rock') {
  const s = createUniverse(seed);
  for (let i = 0; i < 300; i++) act(s, 'gather');
  step(s); act(s, 'form', choice); step(s);
  return s;
}
// 町のある星をひとつ作っておく（ほかのテストはこれを写して使う）
const civStar = (() => { // ルール版11：町ができるかは運しだいなので、町のできる星が見つかるまで seed をかえる
  for (const seed of ['v9a', 'v9b', 'v9c', 'v9d', 'v9e', 'v9f']) {
    const s = born(seed);
    for (let i = 0; i < 3000 && !s.civs.some((c) => c.state === 'alive'); i++) step(s, 12);
    if (s.civs.some((c) => c.state === 'alive')) return s;
  }
  throw new Error('町のある星が見つからない');
})();
const withCiv = () => structuredClone(civStar);
const alive = (s) => s.lineages.filter((L) => !L.extinct);
const rich = (s) => { s.stardust = 1e6; return s; };
function withCoef(o, f) { const old = {}; for (const k of Object.keys(o)) { old[k] = COEF[k]; COEF[k] = o[k]; } try { return f(); } finally { Object.assign(COEF, old); } }

test('ルール版は9・町のある星ができる', () => {
  assert.ok(RULE_VERSION >= 9); // ルール版10 でも9の操作と危機はつづく
  assert.equal(eraOf(civStar), 'civ');
  assert.equal(view(civStar).era, 'civ');
});

test('時代は状態から決まり、行ったり来たりする（時代に合わない操作は押せない）', () => {
  const s = rich(born('v9-era'));
  assert.equal(eraOf(s), 'planet');
  assert.ok(!canAct(s, 'nurture') && !canAct(s, 'wisdom') && canAct(s, 'warm'), '命のない時代は空だけ');
  const c = rich(withCiv());
  assert.ok(canAct(c, 'wisdom') && canAct(c, 'prosper') && canAct(c, 'explore') && canAct(c, 'nurture') && canAct(c, 'rain')); // ルール版12：育む は文明の時代も
  for (const x of c.civs) x.state = 'ruin';
  assert.equal(eraOf(c), 'life');
  c.wise = 0; assert.ok(canAct(c, 'nurture') && canAct(c, 'spread') && !canAct(c, 'wisdom') && !canAct(c, 'prosper'));
  c.wise = 1; assert.ok(canAct(c, 'wisdom') && !canAct(c, 'prosper'), 'ルール版12：かしこい命がいれば 町の前でも 知恵');
  step(c);
  assert.ok(c.events.some((e) => e.type === 'era' && e.tags.from === 'civ' && e.tags.to === 'life'), '時代のかわり目のできごと');
  for (const L of c.lineages) L.extinct = c.tick;
  assert.equal(eraOf(c), 'planet');
});

test('同じ seed・同じ操作なら同じ結果（新しい操作も・replay も同じ）', () => {
  const make = () => {
    const s = withCiv();
    s.stardust = 5000;
    act(s, 'wisdom'); step(s); act(s, 'prosper'); step(s); act(s, 'explore');
    for (let i = 0; i < 60; i++) step(s, 12);
    for (const x of s.civs) x.state = 'ruin';
    step(s); act(s, 'nurture'); step(s); act(s, 'spread');
    runFor(s, 600);
    return s;
  };
  const a = make(), b = make();
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  const s = born('v9-rep');
  advance(s, beginCatchUp(s, 6000 * 1000, 1000)); // 留守のまとめ（log に idle が残る）
  act(s, 'warm'); act(s, 'nurture'); runFor(s, 300); act(s, 'spread'); runFor(s, 300);
  const r = replay('v9-rep', s.log, s.tick);
  assert.equal(JSON.stringify(r.lineages), JSON.stringify(s.lineages));
  assert.equal(JSON.stringify(r.marks), JSON.stringify(s.marks));
});

test('前のセーブ（ルール版8）はそのまま続く：回0・町のあった星はここから危機が来うる', () => {
  const s = withCiv();
  for (const k of ['cycle', 'marks', 'fatigue', 'crisis', 'era', 'cycleCiv', 'landAt']) delete s[k];
  s.ruleVersion = 8;
  assert.equal(view(s).cycle, 0);
  for (let i = 0; i < 50; i++) step(s, 12);
  assert.equal(s.ruleVersion, RULE_VERSION);
  assert.equal(s.cycle, 0);
  assert.ok(s.cycleCiv != null, '町のある星');
  assert.deepEqual(checkInvariants(s), []);
});

test('連打は効き目が弱くなり、時間でもどる（view の fatigue と marks）', () => {
  const s = rich(withCiv());
  const pw = [];
  for (let i = 0; i < 4; i++) { act(s, 'wisdom'); step(s); pw.push(s.marks.filter((m) => m.act === 'wisdom').at(-1).power); }
  assert.ok(pw[0] === 1 && pw[1] < pw[0] && pw[2] < pw[1] && pw[3] < pw[2], pw.join(' '));
  const v = view(s);
  assert.ok(v.fatigue.wisdom > 0.8 && v.fatigue.prosper === 0);
  assert.ok(v.marks.some((m) => m.act === 'wisdom' && m.now > 0));
  for (let i = 0; i < 300; i++) step(s, 12);
  assert.ok(view(s).fatigue.wisdom < 0.01, 'もどる');
  assert.ok(!s.marks.length, 'しるしは終わったら消える');
});

test('あとから来る効き目：しるしの間に起きた関係のあるできごとに cause がつく（決まった規則で）', () => {
  const s = rich(withCiv());
  for (const x of s.civs) x.state = 'ruin';
  step(s);
  const t0 = s.tick;
  act(s, 'nurture'); step(s);
  const mt = s.marks.find((m) => m.act === 'nurture').tick; // 操作は次の tick のはじめに入る
  for (let i = 0; i < 80; i++) step(s, 12);
  const sp = s.events.filter((e) => e.type === 'speciation' && e.t > t0);
  assert.ok(sp.length > 0);
  for (const e of sp) {
    const on = e.t < mt + COEF.markTicks.nurture;
    assert.equal(!!e.cause, on, `${e.t}`);
    if (on) assert.deepEqual(e.cause, { act: 'nurture', tick: mt });
  }
  assert.ok(!s.events.some((e) => e.type === 'extinct' && e.cause), '関係のないできごとにはつかない');
});

test('星の危機は、その回に町ができるまでは来ない', () => {
  withCoef({ crisisRate: 1, civTicks: 1e12 }, () => { // 12/13 ルール版17：ためしの星に町ができないように（町の芽は待たせる）
    const s = born('v9-nocrisis');
    for (let i = 0; i < 600; i++) step(s, 12);
    assert.equal(s.cycleCiv ?? null, null);
    assert.equal(s.crisis, null);
    s.cycleCiv = s.tick;
    step(s, 12);
    assert.equal(s.crisis, null, 'ルール版10：生きている町がない時は来ない');
    const t = withCiv(); t.crisis = null; t.crisisLast = null; delete t.crisisCalm;
    step(t, 12);
    assert.ok(t.crisis && t.crisis.stage === 'omen', '町ができたあとは来うる');
    const v = view(t).crisis;
    assert.ok(['sun', 'asteroid', 'core', 'hot', 'ice'].includes(v.kind) && v.progress >= 0 && v.progress <= 1);
    for (const k of ['sky', 'quake', 'sea', 'sun', 'air', 'cold', 'heat', 'rock']) assert.ok(v.signs[k] >= 0 && v.signs[k] <= 1, k);
  });
});

test('食い止める：効く発明と知恵で守りがたまり、防げたら歴史に。同じ方法は次は効きにくい', () => {
  const s = rich(withCiv());
  const c = s.civs.find((x) => x.state === 'alive');
  c.techs.push({ fn: 'sense', lv: 4, sig: 'v9-sense', mat: 'glass', en: 'crystal', id: 'v9.1' }, { fn: 'defend', lv: 4, sig: 'v9-def', mat: 'metal', en: 'fire', id: 'v9.2' });
  const go = (u) => { u.crisis = { kind: 'asteroid', stage: 'omen', start: u.tick, peakAt: u.tick + 4000, end: u.tick + 5000, defense: 0 }; let n = 0; while (u.crisis && n < 400) { step(u, 12); n++; } return n; };
  act(s, 'wisdom');
  // 12/10 ルール版11：町は危機の間にも発明・知識・数が変わる → 2回めは「1回めの前と同じ星」に、星がおぼえた分（memory）だけを足してくらべる
  const before = structuredClone(s);
  const n1 = withCoef({ defendRate: 0.0003 }, () => go(s));
  assert.equal(s.crisis, null);
  assert.ok(s.history.some((e) => e.type === 'avert' && e.tags.kind === 'asteroid'), '防いだ');
  assert.ok(s.memory.asteroid.sense >= 1);
  before.memory = structuredClone(s.memory);
  const n2 = withCoef({ defendRate: 0.0003 }, () => go(before));
  assert.ok(n2 > n1, `同じ方法は効きにくい ${n1} → ${n2}`);
});


// 防げない危機 → 崩壊 → 星屑 → 材料2つ → 生まれかけ → できあがり → 生きのびた系統がもどる
function collapseFlow() {
  const s = withCiv();
  s.civs.find((c) => c.state === 'alive').techs.push({ fn: 'fly', lv: 3, sig: 'v9-fly', mat: 'silk', en: 'bio', id: 'v9.f' });
  s.crisis = { kind: 'hot', stage: 'peak', start: s.tick - 10, peakAt: s.tick - 5, end: s.tick + 24, defense: 0 };
  const before = new Map(alive(s).map((L) => [L.id, JSON.stringify(L.genome)]));
  for (let i = 0; i < 4 && !s.planet?.shatter; i++) step(s, 12);
  return { s, before };
}
test('崩壊 → 星屑 → 生まれかけ → できあがり を act で通せる・生きのびた系統の遺伝子がつづく', () => {
  const { s, before } = collapseFlow();
  assert.ok(s.planet.shatter && s.phase === 'shatter', 'くだけはじめる');
  assert.ok(s.history.some((e) => e.type === 'collapse'));
  assert.ok(view(s).planet.shatter.progress >= 0);
  assert.ok(!canAct(s, 'warm'), 'くだけている間は集めるだけ');
  const ark = s.ark.map((a) => a.L.id);
  assert.ok(ark.length > 0 && s.ark.some((a) => a.how === 'vault'), `保管庫 ${s.ark.map((a) => a.how)}`);
  runFor(s, COEF.shatterTicks + 2);
  assert.equal(s.planet, null); assert.equal(s.phase, 'dust'); assert.equal(s.cycle, 1);
  const v = view(s);
  assert.ok(v.wreck && v.wreck.cycle === 0 && v.planet === null && v.era === 'planet');
  assert.ok(!canAct(s, 'pick'));
  runFor(s, 100); // 前の星のかけらで少し早くたまる
  assert.ok(s.totalGathered > 30);
  while (!canAct(s, 'pick')) act(s, 'gather'), step(s);
  act(s, 'pick', 'ice'); step(s); act(s, 'pick', 'rock'); step(s);
  assert.ok(s.planet && s.planet.formStart != null && s.planet.cycle === 1);
  assert.ok(s.planet.key.endsWith('#1') && s.planet.key !== v.wreck.key, '地形と色の key は新しい');
  assert.ok(s.history.some((e) => e.type === 'reborn' && e.tags.cycle === 1));
  act(s, 'comet'); step(s);
  for (let i = 0; i < 2000 && s.ark?.length; i++) step(s, 12);
  assert.ok(!s.ark.length, 'みんなもどった');
  const back = s.lineages.filter((L) => ark.includes(L.id));
  assert.ok(back.length > 0);
  const had = back.filter((L) => before.has(L.id)); // 12/12：くだける前の 数 tick に生まれた系統も保管庫に入ることがある（その系統は くらべる前の値がない）
  assert.ok(had.length > 0);
  for (const L of had) assert.equal(JSON.stringify(L.genome), before.get(L.id), `${L.id} の遺伝子はそのまま`);
  assert.ok(s.history.some((e) => e.type === 'return'));
  assert.ok(s.oldRuins?.length === 1 && s.oldRuins[0].techs.length > 0, '前の町は地層の下の遺跡に');
  assert.ok((s.eras || []).some((e) => e.collapse === 1), '崩壊の層');
  assert.deepEqual(checkInvariants(s), []);
});

test('遺跡：新しい回の町が探求すると、前の星の発明がよみがえる', () => {
  const s = rich(withCiv());
  const c = s.civs.find((x) => x.state === 'alive');
  s.oldRuins = [{ cycle: 0, name: 'むかし', n: 3, knowledge: 500, techs: [{ fn: 'compute', lv: 5, sig: 'v9-old-compute', mat: 'crystal', en: 'crystal' }] }];
  act(s, 'explore');
  withCoef({ exploreRuin: 3000 }, () => { for (let i = 0; i < 40 && !c.techs.some((x) => x.sig === 'v9-old-compute'); i++) step(s, 12); });
  assert.ok(c.techs.some((x) => x.sig === 'v9-old-compute' && x.got === 'old0'));
  assert.ok(s.events.some((e) => e.type === 'rediscover' && e.tags.old === 0));
});

test('コロニーの場所 colonySpot：{ i, x, y, region, under }・海の底もある・窓の場所と同じ', () => {
  const s = civStar, p = s.planet, c = colonyOf(p);
  for (const k of ['i', 'x', 'y', 'region', 'under']) assert.ok(k in c, k);
  assert.equal(c.i, c.y * 160 + c.x);
  const sea = colonySpot({ key: p.key, rare: p.rare, terra: p.terra, oceanFrac: derive(p).oceanFrac, under: true });
  assert.ok(sea.under && ['r3', 'r7'].includes(sea.region), sea.region);
  const v = view(s).planet;
  assert.deepEqual(v.colony, c);
  assert.equal(planetLook(v, p.key).spot, c.i, 'look.js の窓の場所も同じ');
});

test('負の数や NaN にならない（危機の山場・まとめて進める）', () => {
  for (const kind of ['sun', 'core', 'ice']) {
    const s = withCiv();
    s.crisis = { kind, stage: 'omen', start: s.tick, peakAt: s.tick + 600, end: s.tick + 3000, defense: 0 };
    for (let i = 0; i < 240 && s.planet && !s.planet.shatter; i++) step(s, 12);
    assert.deepEqual(checkInvariants(s), [], kind);
    for (const L of alive(s)) for (const x of Object.values(L.pops)) assert.ok(Number.isFinite(x) && x >= 0);
  }
});

test('回ごとの節目 milestones：歴史から押し出されない・崩壊と生まれ変わりも残る・前のセーブは history から', () => {
  const { s } = collapseFlow();
  runFor(s, COEF.shatterTicks + 2);
  while (!canAct(s, 'pick')) act(s, 'gather'), step(s);
  act(s, 'pick', 'ice'); step(s); act(s, 'pick', 'rock'); step(s);
  for (let i = 0; i < 200; i++) addEventFlood(s); // major のできごとをたくさん（history の80件をこえる）
  const v = view(s), types = v.milestones.map((m) => m.type);
  for (const t of ['planet', 'land', 'civ', 'collapse', 'reborn']) assert.ok(types.includes(t), t);
  assert.ok(!s.history.some((e) => e.type === 'collapse'), 'history からは押し出された');
  for (const m of v.milestones) { assert.ok(typeof m.text === 'string' && m.text.length && Number.isFinite(m.tick) && Number.isInteger(m.cycle), m.type); }
  for (const m of v.milestones) assert.doesNotMatch(m.text, /[0-9０-９]/, `milestones の text に数字：${m.text}`);
  assert.ok(v.milestones.find((m) => m.type === 'reborn').cycle === 1 && v.milestones.find((m) => m.type === 'collapse').cycle === 0);
  const old = structuredClone(civStar);
  delete old.milestones;
  assert.ok(view(old).milestones.some((m) => m.type === 'planet'), '前のセーブは history から');
});

test('前のセーブ（町のある星）をルール版9へ移しかえてしばらくは、危機が始まらない', () => {
  withCoef({ crisisRate: 1 }, () => {
    const s = withCiv();
    s.ruleVersion = 8; delete s.cycleCiv; delete s.milestones;
    step(s, 12);
    assert.ok(s.cycleCiv != null && s.crisisCalm > s.tick);
    for (let i = 0; i < Math.floor(COEF.crisisGrace / 12) - 2; i++) step(s, 12);
    assert.equal(s.crisis, null, 'しばらくは来ない');
    for (let i = 0; i < 4; i++) step(s, 12);
    assert.ok(s.crisis, 'そのあとは来うる');
    assert.ok(s.milestones.length > 0);
  });
});

test('milestones の text に数字（0〜9・０〜９）が入らない（くり返し・古い回のまとめも）', async () => {
  const { milestoneText } = await import('../src/sim/events.js');
  const list = [
    { type: 'cycle', cycle: 3, tags: { name: 'アルミ', land: true, civ: true, avert: 4, crisis: 5, collapse: 'ice' } },
    { type: 'cycle', cycle: 0, tags: { name: 'ソラ', avert: 1 } },
    { type: 'avert', target: 'p0', tags: { kind: 'sun', more: 7 } },
    { type: 'civ', target: 'C12', tags: { lineage: 'L345', material: 'stone' } },
    { type: 'rediscover', target: 'C9', tags: { old: 2, fn: 'compute', lv: 5 } },
    { type: 'reborn', target: 'p0', tags: { name: 'ミナ', cycle: 2 } },
  ];
  for (const m of list) assert.doesNotMatch(milestoneText(m), /[0-9０-９]/, milestoneText(m));
  assert.match(milestoneText(list[0]), /むかしの星 アルミ.*危機を なんども 防いだ/);
  assert.match(milestoneText(list[1]), /危機を 防いだ/);
  assert.match(milestoneText(list[2]), /（このあとも なんども）$/);
  for (const m of view(civStar).milestones) assert.doesNotMatch(m.text, /[0-9０-９]/, m.text);
});
