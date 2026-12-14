// ルール版22（12/14 しょーくん「A と B を徹底的に」「名前も必ずしも引き継がなくていい」）
//   名前：体つき・部品・もようの言葉（アシナガ・タレミミ・ブチ…）・大きく変わった子（体型が変わる・つり合いが跳ぶ・部品が かわる）は 親の名前を受けつがない
//   ホログラム：体つき・部品・星に多い すがた（絵で見えている物だけ・数字なし・フォントの字だけ）
//   しくみは21と同じ（名前は見た目だけ・乱数を使わない）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createUniverse, act, step, view, canAct, CHOICES } from '../src/sim/world.js';
import { RULE_VERSION } from '../src/sim/params.js';
import { withGenes } from '../src/sim/genome.js';
import { randomDNA, drawCreature, SHAPE_KEYS } from '../src/art/creature.js';
import { lookFacts, lookNames, lookJump, shapeSay, partSay, LOOK_WORDS } from '../src/art/creature-look.js';
import { rootName, childName, nameText, JUMP } from '../src/sim/naming.js';
import { creatureInfo, bodyLines } from '../src/view/creature-info.js';
import { fontOK } from '../src/view/assistant.js';
import { makeRng } from '../src/core/rng.js';

test('ルール版は22 から', () => assert.ok(RULE_VERSION >= 22));

const base = (seed, o = {}) => withGenes({ dna: { ...randomDNA(seed), ...o } });
const pix = (d) => JSON.stringify(drawCreature(d, 0).pixels);

test('体つき：絵に出る時だけ（脚のない体型に あしの言葉はない・まん中は言わない）・絵も ちゃんと変わっている', () => {
  for (let i = 0; i < 60; i++) {
    const g = base(`v22-sh-${i}`, { legK: 0.95, neckK: 0.5, bodyK: 0.5, limbW: 0.5, taper: 0.5, poise: 0.5 }), f = lookFacts(g.dna);
    const legs = f.shape.find((x) => x.k === 'legK');
    if (['blob', 'floater', 'plantoid', 'crystal', 'serpent', 'fish'].includes(g.dna.bodyPlan)) assert.equal(legs, undefined, g.dna.bodyPlan);
    if (legs) { assert.equal(legs.up, true); assert.notEqual(pix(g.dna), pix({ ...g.dna, legK: 0.5 }), 'あしが ながいなら 絵も ちがう'); }
    assert.ok(f.shape.every((x) => x.k === 'legK'), 'まん中（0.5）の つり合いは 言わない');
  }
  const none = lookFacts(randomDNA('v22-old'));
  assert.deepEqual(none.shape, []); // 前のセーブ（つり合いの遺伝子なし）は 何も言わない
});

test('部品：絵に出る物だけ（目のない子に 目の数なし・警告色の子に もようなし）', () => {
  let saw = 0;
  for (let i = 0; i < 80; i++) {
    const g = base(`v22-pt-${i}`, { earK: 0.9, earF: 2, tailF: 1, patF: 2, eyeN: 0.05, eyeDev: 0.5 }), f = lookFacts(g.dna);
    for (const p of f.parts) assert.ok(partSay(p), `${p.g}:${p.f}`);
    if (f.parts.some((p) => p.g === 'eye')) saw++;
    const blind = lookFacts({ ...g.dna, eyeDev: 0 });
    assert.ok(!blind.parts.some((p) => p.g === 'eye'), '目のない子');
    const warn = lookFacts({ ...g.dna, warn: 0.9 });
    assert.ok(!warn.parts.some((p) => p.g === 'pat'), '警告色の子');
  }
  assert.ok(saw > 10);
  assert.deepEqual(lookFacts(randomDNA('v22-old2')).parts, []); // 部品の遺伝子なし＝前と同じ
});

test('名前：体つき・部品の言葉が入る（11字まで）・数字なし', () => {
  let withLook = 0;
  for (let i = 0; i < 120; i++) {
    const g = base(`v22-nm-${i}`, { legK: 0.95, earK: 0.95, earF: 2, tailF: 1, patF: 2 });
    const n = rootName(g, { r1: 1 }), s = nameText(n);
    assert.ok(s.length <= 11, s); assert.ok(/^[ァ-ヶー]+$/.test(s), s);
    if (n.look) { withLook++; assert.ok(LOOK_WORDS.has(n.look) || ['ヒトツメ', 'ヤツメ'].includes(n.look), n.look); }
    assert.ok(!(n.feat && n.look && (n.look.includes(n.feat) || n.feat.includes(n.look))), `${n.look} ${n.feat}`); // 同じ言葉を 2回 言わない
  }
  assert.ok(withLook > 40, `${withLook}`);
  const ln = lookNames(lookFacts(base('v22-nm-x', { earK: 0.95, earF: 2 }).dna));
  assert.ok(Array.isArray(ln.looks));
});

test('大きく変わった子は 新しい名前・少しの違いは 受けつぐ', () => {
  const pg = base('v22-par', { legK: 0.5, earK: 0.9, earF: 2, tailF: 1 });
  const parent = { genome: pg, pops: { r1: 1 } };
  parent.name = rootName(pg, parent.pops);
  // 少しの違い：親の言葉が のこる
  const small = { ...pg, dna: { ...pg.dna, legK: 0.52, seed: 'v22-small' } };
  assert.ok(lookJump(pg.dna, small.dna) < JUMP);
  const ns = childName(parent, small, { r1: 1 });
  assert.equal(ns.stem, parent.name.stem);
  // 体型が変わった：親の名前を受けつがない（自分の体から）
  const other = ['quad', 'biped', 'blob', 'floater'].find((p) => p !== pg.dna.bodyPlan);
  const big = withGenes({ dna: { ...pg.dna, bodyPlan: other, seed: 'v22-big' } });
  assert.ok(lookJump(pg.dna, big.dna) >= JUMP);
  const nb = childName(parent, big, { r1: 1 }), fresh = rootName(big, { r1: 1 });
  assert.ok(nameText(nb) === nameText(fresh) || nameText(nb) === `${nameText(fresh)}モドキ`.slice(0, 99) || nb.suf === 'モドキ', `${nameText(nb)} / ${nameText(fresh)}`);
  assert.notEqual(nameText(nb), nameText(parent.name));
});

test('ホログラム：体つき・部品・星に多い すがた（7行まで・数字なし・フォントの字だけ）', () => {
  const s = createUniverse('v22-holo'), r = makeRng('bal-born', 'v22-holo');
  while (!canAct(s, 'pick')) { act(s, 'gather'); step(s); }
  for (let j = 0; j < 60; j++) act(s, 'gather');
  step(s); act(s, 'pick', r.pick(CHOICES)); step(s); act(s, 'pick', r.pick(CHOICES)); step(s);
  while (s.tick < 3000) step(s, 10);
  const v = view(s);
  assert.ok(v.planet.key, '星の key が見える（星のくせ）');
  let body = 0, star = 0;
  for (const l of v.lineages) {
    const info = creatureInfo(l, v);
    assert.ok(info.lines.length <= 7);
    for (const x of info.lines) { assert.ok(!/[0-9０-９]/.test(x), x); assert.ok(fontOK(x.replace(/​/g, '')), x); }
    const b = bodyLines(l, v);
    if (b.length) body++;
    if (b.some((x) => x.includes('ほし'))) star++;
  }
  assert.ok(body >= v.lineages.length / 2, `${body}/${v.lineages.length}`);
  // ほかに 同じ すがたの子が いない時は「星に多い」と言わない
  const one = { ...v, lineages: v.lineages.slice(0, 1) };
  assert.ok(!bodyLines(one.lineages[0], one).some((x) => x.includes('ほし')));
});

test('しくみは名前のほか 21と同じ：名前は乱数を使わない（同じ星を2回進めて同じ）', () => {
  const run = () => { const s = createUniverse('v22-same'); while (!canAct(s, 'pick')) { act(s, 'gather'); step(s); } step(s); act(s, 'pick', CHOICES[0]); step(s); act(s, 'pick', CHOICES[1]); step(s); while (s.tick < 1500) step(s, 10); return s; };
  const a = run(), b = run();
  assert.deepEqual(a.lineages.map((L) => nameText(L.name)), b.lineages.map((L) => nameText(L.name)));
  assert.deepEqual(SHAPE_KEYS.length, 6);
});

test('#849：上の壁の「写す」と音量は 見えない当たりで 44px（見た目の高さは --rowh のまま）', async () => {
  const { readFile } = await import('node:fs/promises');
  const html = await readFile(new URL('../src/index.html', import.meta.url), 'utf8');
  assert.match(html, /\.pb\.corner::before, #snd::before \{[^}]*44px - var\(--rowh\)/);
  assert.match(html, /\.pb\.corner \{ --hit: 0px; height: var\(--rowh\);/);
  assert.match(html, /#snd \{[^}]*height: var\(--rowh\);/);
});
