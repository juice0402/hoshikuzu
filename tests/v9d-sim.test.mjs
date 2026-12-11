// 12/9 ゲームのデバッグ（しくみ）：見つけたバグの直しを見張る（ルール版10）
//   cause は効き目の道があるしるしだけ・向きのあるできごとは向きに合うしるしだけ・町の移住はほぼ同じ数ではゆれない・
//   酸素のできごとは しきいのまわりのゆれで何度も出ない・くだけた星のしるしは次の星に持ちこさない・ルール版9のセーブはそのまま続く・
//   留守のまとめの途中で押しても replay で同じにもどる
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createUniverse, act, step, derive, checkInvariants, eraOf, beginCatchUp, advance, replay } from '../src/sim/world.js';
import { addEvent } from '../src/sim/events.js';
import { COEF, RULE_VERSION } from '../src/sim/params.js';

function born(seed, choice = 'rock') {
  const s = createUniverse(seed);
  for (let i = 0; i < 300; i++) act(s, 'gather');
  step(s); act(s, 'form', choice); step(s);
  return s;
}
// 町のある星（この seed は 3000 tick ほどで町ができる）
const civStar = (() => { // 12/10 ルール版11：星の様子が変わったので、町が 1000 tick より長くつづく星を seed をかえて さがす
  for (const seed of ['dbg4', 'dbg5', 'dbg6', 'dbg7', 'dbg8', 'dbg9', 'dbg10', 'dbg11']) {
    const s = born(seed, 'ice');
    for (let i = 0; i < 3000 && !s.civs.some((c) => c.state === 'alive'); i++) step(s, 12);
    if (!s.civs.some((c) => c.state === 'alive')) continue;
    const t = structuredClone(s); let ok = true;
    for (let i = 0; i < 1000 && ok; i++) { step(t); ok = t.civs.some((c) => c.state === 'alive'); }
    if (ok) return s;
  }
  throw new Error('町のつづく星が見つからない');
})();
const withCiv = () => structuredClone(civStar);
const markAt = (s, act) => s.marks.push({ act, tick: s.tick, until: s.tick + COEF.markTicks[act], power: 1 });

test('ルール版は10より新しい', () => assert.ok(RULE_VERSION >= 10)); // 12/10 ルール版11

test('気候のできごと：あたたかくなった時は「温める」・ひえた時は「冷やす」のしるしだけ（逆の向きはつけない）', () => {
  const s = createUniverse('v9d-c');
  markAt(s, 'cool');
  assert.equal(addEvent(s, 'climate', 'p0', { dir: 1, temp: 30 }, true).cause, undefined, '冷やしたのにあたたかくなった');
  assert.deepEqual(addEvent(s, 'climate', 'p0', { dir: -1, temp: 10 }, true).cause, { act: 'cool', tick: s.tick });
  markAt(s, 'warm');
  assert.deepEqual(addEvent(s, 'climate', 'p0', { dir: 1, temp: 30 }, true).cause, { act: 'warm', tick: s.tick });
  assert.deepEqual(addEvent(s, 'climate', 'p0', { dir: -1, temp: 10 }, true).cause, { act: 'cool', tick: s.tick }, '新しい温めるより、向きの合う冷やす');
});

test('効き目の道がないしるしは cause にしない（町←知恵・枝分かれ←広げる・命のもどり←育む）', () => {
  const s = createUniverse('v9d-u');
  for (const a of ['wisdom', 'spread', 'nurture']) markAt(s, a);
  assert.equal(addEvent(s, 'civ', 'C1', {}, true).cause?.act, 'nurture', '町は育む（数がふえる）から');
  assert.equal(addEvent(s, 'speciation', 'L9', {}, false).cause?.act, 'nurture');
  assert.equal(addEvent(s, 'return', 'p0', { how: 'wild', n: 1 }, true).cause, undefined);
  const t = createUniverse('v9d-u2');
  for (const a of ['wisdom', 'spread']) markAt(t, a);
  assert.equal(addEvent(t, 'civ', 'C1', {}, true).cause, undefined);
  assert.equal(addEvent(t, 'speciation', 'L9', {}, false).cause, undefined);
  markAt(t, 'prosper');
  assert.equal(addEvent(t, 'civ', 'C2', {}, true).cause?.act, 'prosper');
});

test('町の移住：ほぼ同じ数の地域へはゆれない・はっきり多くなったら動く', () => {
  const s = withCiv();
  const c = s.civs.find((x) => x.state === 'alive');
  assert.ok(c, '町がある');
  const L = s.lineages.find((x) => x.id === c.lineageId), cur = c.home;
  const area = derive(s.planet).area, other = Object.keys(area).filter((id) => id !== cur).sort((a, b) => area[b] - area[a])[0]; // 広い地域（すぐには減らない）
  const base = Math.max(200, L.pops[cur] || 0);
  for (const id of Object.keys(L.pops)) L.pops[id] = Math.min(L.pops[id], base * 0.3);
  L.pops[cur] = base; L.pops[other] = base * 1.1; // 前は数 tick ごとに行ったり来たりしていた
  const t0 = s.tick;
  step(s);
  assert.equal(c.home, cur, '1割多いだけでは動かない');
  assert.ok(!s.events.some((e) => e.type === 'migrate' && e.t > t0));
  L.pops[other] = (L.pops[cur] || 0) * 3;
  step(s);
  assert.equal(c.home, cur, 'ルール版15：3倍でも すぐには動かない（季節の行き来で 行ったり来たりしない）');
  for (let i = 0; i < COEF.civMoveHold + 2 && c.home === cur; i++) { L.pops[cur] = base; L.pops[other] = base * 3; step(s); }
  assert.equal(c.home, other, '3倍が civMoveHold つづいたら動く');
  assert.ok(s.events.some((e) => e.type === 'migrate' && e.target === c.id && e.t > t0));
});

test('酸素のできごと：しきいのまわりのゆれでは1回だけ・一度うすくなってから また ふえた時はもう1回', () => {
  const s = withCiv(), p = s.planet;
  const setR = (r) => { const o = p.co2 + p.nitrogen; p.oxygen = (r * o) / (1 - r); };
  const ox = () => s.events.filter((e) => e.type === 'oxygen').length;
  delete p.o2Low;
  const seq = [], old = COEF.photosynthesis;
  COEF.photosynthesis *= 400; // 12/10 ルール版11・13：星の様子が変わったので、1 tick で 0.12 をこえるように光合成を強く（見るのは できごとの出方だけ）
  try { for (const r of [0.1199, 0.1199, 0.1199, 0.05, 0.1199]) { setR(r); const n0 = ox(); step(s); seq.push(ox() - n0); } } finally { COEF.photosynthesis = old; }
  assert.ok(derive(p).o2ratio >= 0.12, 'この星は1 tick で 0.12 をこえる');
  assert.deepEqual(seq, [1, 0, 0, 0, 1]);
});

test('くだけた星のしるしは、次の星に持ちこさない', () => {
  const s = withCiv();
  s.stardust = 1e6;
  assert.equal(eraOf(s), 'civ');
  assert.ok(act(s, 'prosper')); step(s);
  assert.ok(s.marks.some((m) => m.act === 'prosper'));
  s.crisis = { kind: 'hot', stage: 'peak', start: s.tick - 10, peakAt: s.tick - 5, end: s.tick + 2, defense: 0 };
  for (let i = 0; i < 30 && !s.planet?.shatter; i++) step(s);
  assert.ok(s.planet.shatter, 'くだけた');
  assert.deepEqual(s.marks, []);
  assert.deepEqual(checkInvariants(s), []);
});

test('ルール版9のセーブは、そのまま続く', () => {
  const s = withCiv();
  s.ruleVersion = 9;
  for (let i = 0; i < 20; i++) step(s, 12);
  assert.equal(s.ruleVersion, RULE_VERSION);
  assert.ok(s.civs.length > 0);
  assert.deepEqual(checkInvariants(s), []);
});

test('留守のまとめの途中で押しても、replay で同じ世界にもどる', () => {
  const s = born('v9d-r');
  for (let i = 0; i < 200; i++) step(s);
  const job = beginCatchUp(s, 1.5 * 3600 * 1000, 1000);
  let k = 0;
  while (!advance(s, job, 6)) if (++k === 10) { act(s, 'gather'); act(s, 'warm'); act(s, eraOf(s) === 'civ' ? 'wisdom' : 'nurture'); }
  assert.ok(s.log.some((e) => e.type === 'warm'), '押せた');
  const again = replay(s.seed, s.log, s.tick), strip = (x) => { const c = structuredClone(x); delete c.log; return JSON.stringify(c); };
  assert.equal(strip(again), strip(s));
});

test('新しい町が受けつぐ知識は、いちばん物知りだった町より多くならない（町ができては ほろびるたびに ふくらまない）', () => {
  const s = withCiv();
  const c0 = s.civs.find((x) => x.state === 'alive'), long = s.tick - COEF.civRest - 1;
  for (let i = 0; i < 11; i++) s.civs.push({ ...structuredClone(c0), id: `CR${i}`, state: 'ruin', ruin: 0, ended: long, knowledge: 1000 });
  Object.assign(c0, { state: 'ruin', ruin: 0, ended: long, knowledge: 1000 });
  s.legacy = 0; delete s.knowTop;
  s.civProgress[c0.lineageId] = COEF.civTicks; // 町の芽はもう育っている
  const id = `C${s.nextCiv}`;
  step(s);
  const c = s.civs.find((x) => x.id === id);
  assert.ok(c, '新しい町ができた');
  assert.ok(c.knowledge <= 1001, `${c.knowledge}`); // 1000＋この tick の自分の分。前は 12の遺跡の2割ずつ＝2400
  assert.ok(c.knowledge > 500, '受けつぎはある');
});

test('同じ tick に2回押して星屑が足りない時、2回めは「押せない」（押したのに何も起きない、をなくす）', () => {
  const s = withCiv();
  for (const x of s.civs) x.state = 'ruin';
  step(s);
  assert.equal(eraOf(s), 'life');
  s.stardust = COEF.costs.nurture + 10;
  assert.equal(act(s, 'nurture'), true);
  assert.equal(act(s, 'nurture'), false, '2回めの分の星屑はない');
  assert.equal(act(s, 'warm'), false);
  s.stardust = COEF.costs.nurture * 2;
  assert.equal(act(s, 'nurture'), true, 'ちょうど2回分ならもう1回');
  step(s);
  assert.equal(s.marks.filter((m) => m.act === 'nurture').length, 2);
  assert.ok(s.stardust >= 0);
});

// ---- 12/9 夜2（しょーくん「全部おすすめの直し方をして」）----
test('つかれ：星屑のたまる速さ（約75 tick に1回）で押しつづけても、効き目が3割くらいは残る', () => {
  const s = withCiv();
  s.stardust = 1e6;
  const pw = [];
  for (let i = 0; i < 12; i++) {
    assert.ok(act(s, 'wisdom')); step(s);
    pw.push(s.marks.filter((m) => m.act === 'wisdom').at(-1).power);
    for (let j = 0; j < 74; j++) step(s);
    if (!s.civs.some((c) => c.state === 'alive')) break;
  }
  assert.ok(pw.length >= 6, '押せた回数');
  assert.ok(pw.at(-1) >= 0.2, `さいごの効き目 ${pw.at(-1)}`);
  assert.ok(pw[1] < pw[0], '続けて押すと弱くなる（連打のしくみは残す）');
});

test('危機：生きている町がない時は始まらない・途中で町がなくなったら止まって待つ（くだけない）', () => {
  const s = withCiv();
  s.crisis = { kind: 'core', stage: 'peak', start: s.tick - 100, peakAt: s.tick - 50, end: s.tick + 40, defense: 0 };
  for (const c of s.civs) if (c.state === 'alive') { c.state = 'ruin'; c.ruin = 0; c.ended = s.tick; }
  const n2 = s.planet.nitrogen;
  for (let i = 0; i < 400; i++) { step(s); if (s.civs.some((c) => c.state === 'alive')) break; }
  assert.ok(!s.planet.shatter && s.crisis, '町がないあいだは くだけない');
  assert.ok(s.planet.nitrogen >= n2 * 0.999 || s.civs.some((c) => c.state === 'alive'), '待っているあいだは 星の芯の危機でも空気がへらない');
  assert.deepEqual(checkInvariants(s), []);
  // 町がない星では、新しい危機は始まらない
  const t = withCiv();
  for (const c of t.civs) if (c.state === 'alive') { c.state = 'ruin'; c.ruin = 0; c.ended = t.tick; }
  const rate = COEF.crisisRate; COEF.crisisRate = 1; // どの tick でも起きる強さにしても
  try { step(t); assert.equal(t.crisis, null); } finally { COEF.crisisRate = rate; }
});

test('生まれ変わりで海に降りる割合は小さく（陸のほとんどない水の星とあわせて約4回に1回）', () => {
  assert.ok(COEF.seaLanding <= 0.08);
});
