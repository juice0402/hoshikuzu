// ルール版12（12/10 しょーくん）：親の階層（大気・生命・文明）に合わせた しくみ
//   育む・広げる は文明の時代も／知恵は町の前でも かしこい命がいれば（s.wise）→ 次の町の向き（lore）と はじめの知識。町の早さは変えない
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createUniverse, act, step, view, canAct, eraOf, eraOk, checkInvariants } from '../src/sim/world.js';
import { COEF, RULE_VERSION } from '../src/sim/params.js';
import { traits } from '../src/sim/genome.js';

const born = (seed, choice = 'rock') => { const s = createUniverse(seed); for (let i = 0; i < 300; i++) act(s, 'gather'); step(s); act(s, 'form', choice); step(s); return s; };
const civOf = (s) => s.civs.find((c) => c.state === 'alive');
// 町の前に かしこい命がいる星（命の時代・s.wise）
const wiseStar = (() => {
  for (const seed of ['v12a', 'v12b', 'v12c', 'v12d', 'v12e', 'v12f', 'v12g', 'v12h']) {
    const s = born(seed);
    for (let i = 0; i < 2500 && !civOf(s); i++) { step(s, 12); if (s.wise && eraOf(s) === 'life') return s; }
  }
  throw new Error('町の前に かしこい命がいる星が見つからない');
})();

test('ルール版は12より新しい', () => assert.ok(RULE_VERSION >= 12)); // 12/10 ルール版13

test('かしこい命は 町の芽の手前：view に wise・知恵は命の時代でも押せる・繁栄と探求は押せない', () => {
  const s = structuredClone(wiseStar); s.stardust += 500;
  assert.equal(eraOf(s), 'life'); assert.equal(view(s).wise, true);
  assert.ok(canAct(s, 'wisdom'), '知恵'); assert.ok(!canAct(s, 'prosper'), '繁栄は町から'); assert.ok(!canAct(s, 'explore'), '探求は町から');
  assert.ok(canAct(s, 'nurture') && canAct(s, 'spread'));
  s.wise = 0; assert.ok(!canAct(s, 'wisdom'), 'かしこい命がいない時は 知恵なし');
  assert.ok(COEF.wiseSap < COEF.civSapience && COEF.wiseSwarm < 1, 'しきいは 町の芽より低い');
});

test('eraOk：育む・広げる は文明の時代も', () => {
  const s = structuredClone(wiseStar);
  s.civs.push({ id: 'Cx', lineageId: s.lineages.find((L) => !L.extinct).id, state: 'alive', techs: [], knowledge: 0, home: 'r1' });
  assert.equal(eraOf(s), 'civ');
  for (const k of ['nurture', 'spread', 'wisdom', 'prosper', 'explore']) assert.ok(eraOk(s, k), k);
});

// ルール版16（12/12 しょーくん「押した時は体感で方向が変わって欲しい」）：町の前の知恵は かしこい命も もっとかしこくする（町は早くなりやすい・いくつもの星で tests/v16）。
//   1つの星では 体が変わって 町の時刻や系統が かわることもある（運しだい）ので、ここは lore と はじめの知識だけを見る
test('町の前の知恵：その町は lore と多い知識を持つ・lore は使いきる・かしこい命は もっとかしこく', () => {
  const A = structuredClone(wiseStar), B = structuredClone(wiseStar);
  A.stardust += 500; B.stardust += 500;
  const sap = (s) => Math.max(...s.lineages.filter((L) => !L.extinct).map((L) => traits(L.genome).sapience));
  for (let i = 0; i < 3; i++) { assert.ok(act(B, 'wisdom')); step(A); step(B); }
  assert.ok(B.lore > 0 && B.lore <= 1, 'lore がたまる'); assert.ok(!A.lore);
  assert.ok(B.fatigue.wisdom > 0, '続けて押すと つかれる');
  assert.ok(sap(B) > sap(A) + 0.03, `かしこい命 ${sap(B).toFixed(2)} と ${sap(A).toFixed(2)}`);
  let n = 0, lore = 0;
  while (!civOf(B) && n < 4000) { lore = B.lore; step(B, 12); n++; }
  const cb = civOf(B);
  assert.ok(cb, '知恵を押した星も町ができる');
  assert.ok(cb.lore > 0 && Math.abs(cb.lore - lore) < 1e-9); assert.ok(cb.knowledge >= COEF.loreKnow * cb.lore - 1e-9, 'はじめの知識');
  assert.equal(B.lore, 0, '町ができたら使いきる');
  n = 0; while (!civOf(A) && n < 4000) { step(A, 12); n++; }
  assert.ok(civOf(A) && !civOf(A).lore, '押さない星の町は lore なし');
  assert.deepEqual(checkInvariants(B), []);
});

test('前のセーブ（ルール版11）は 新しいルールでそのまま続く', () => {
  const s = structuredClone(wiseStar); s.ruleVersion = 11; delete s.wise;
  step(s); assert.equal(s.ruleVersion, RULE_VERSION); assert.ok(s.wise === 0 || s.wise === 1);
});
